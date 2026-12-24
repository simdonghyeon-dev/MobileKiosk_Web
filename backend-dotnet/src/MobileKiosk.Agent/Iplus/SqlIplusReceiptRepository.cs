using System.Collections.Concurrent;
using System.Data;
using System.Data.SqlClient;
using Microsoft.Extensions.Options;

namespace MobileKiosk.Agent.Iplus;

public sealed class SqlIplusReceiptRepository(
    IOptions<IplusOptions> options,
    IIplusConnectionFactory connectionFactory) : IIplusReceiptRepository
{
    private static readonly ConcurrentDictionary<string, bool> PhoneDigitsColumnCache = new(StringComparer.Ordinal);

    private string HospCode => options.Value.EffectiveHospCode;

    public async Task<IReadOnlyList<IplusPatient>> FindPatientsByChartNoAsync(
        string chartNo,
        CancellationToken cancellationToken)
    {
        var trimmedChartNo = chartNo?.Trim() ?? "";
        if (string.IsNullOrEmpty(trimmedChartNo))
            return [];
        const string sql = """
            SELECT PTNTIDNO, PTNTNAME, PTNTBITH, PTNTMOBL
            FROM dbo.PMCPTNT
            WHERE HOSPCODE = @HospCode AND PTNTIDNO = @ChartNo
            ORDER BY PTNTIDNO ASC
            """;

        await using var connection = connectionFactory.CreateConnection();
        await connection.OpenAsync(cancellationToken);

        await using var command = new SqlCommand(sql, connection);
        command.Parameters.Add(new SqlParameter("@HospCode", SqlDbType.VarChar, Math.Max(2, HospCode.Length)) { Value = HospCode });
        command.Parameters.Add(new SqlParameter("@ChartNo", SqlDbType.VarChar, 13) { Value = trimmedChartNo });

        return await ReadPatientsAsync(command, cancellationToken);
    }

    public async Task<IReadOnlyList<IplusPatient>> FindPatientsByPhoneAsync(
        string normalizedPhone,
        CancellationToken cancellationToken)
    {
        const string computedDigitsSql = """
            SELECT PTNTIDNO, PTNTNAME, PTNTBITH, PTNTMOBL
            FROM dbo.PMCPTNT
            WHERE HOSPCODE = @HospCode
              AND PTNTMOBL = @Phone
            ORDER BY PTNTIDNO ASC
            """;

        const string indexedSql = """
            SELECT PTNTIDNO, PTNTNAME, PTNTBITH, PTNTMOBL
            FROM dbo.PMCPTNT
            WHERE HOSPCODE = @HospCode
              AND PTNTMOBL IN (@Phone, @FormattedPhone, @SpaceFormattedPhone)
            ORDER BY PTNTIDNO ASC
            """;

        const string fallbackSql = """
            SELECT PTNTIDNO, PTNTNAME, PTNTBITH, PTNTMOBL
            FROM dbo.PMCPTNT
            WHERE HOSPCODE = @HospCode
              AND REPLACE(REPLACE(LTRIM(RTRIM(PTNTMOBL)), '-', ''), ' ', '') = @Phone
            ORDER BY PTNTIDNO ASC
            """;

        var digits = IplusPhone.NormalizeDigits(normalizedPhone);
        if (string.IsNullOrEmpty(digits))
            return [];

        var formattedPhone = FormatHyphenatedPhone(digits);
        var spaceFormattedPhone = FormatSpaceSeparatedPhone(digits);

        await using var connection = connectionFactory.CreateConnection();
        await connection.OpenAsync(cancellationToken);

        if (await HasPhoneDigitsColumnAsync(connection, cancellationToken))
        {
            await using var computedCommand = new SqlCommand(computedDigitsSql, connection);
            computedCommand.Parameters.Add(new SqlParameter("@HospCode", SqlDbType.VarChar, Math.Max(2, HospCode.Length)) { Value = HospCode });
            computedCommand.Parameters.Add(new SqlParameter("@Phone", SqlDbType.VarChar, 15) { Value = digits });

            return await ReadPatientsAsync(computedCommand, cancellationToken);
        }

        await using (var indexedCommand = new SqlCommand(indexedSql, connection))
        {
            indexedCommand.Parameters.Add(new SqlParameter("@HospCode", SqlDbType.VarChar, Math.Max(2, HospCode.Length)) { Value = HospCode });
            indexedCommand.Parameters.Add(new SqlParameter("@Phone", SqlDbType.VarChar, 15) { Value = digits });
            indexedCommand.Parameters.Add(new SqlParameter("@FormattedPhone", SqlDbType.VarChar, 15) { Value = formattedPhone });
            indexedCommand.Parameters.Add(new SqlParameter("@SpaceFormattedPhone", SqlDbType.VarChar, 15) { Value = spaceFormattedPhone });

            var indexedResults = await ReadPatientsAsync(indexedCommand, cancellationToken);
            if (indexedResults.Count > 0)
                return indexedResults;
        }

        await using var fallbackCommand = new SqlCommand(fallbackSql, connection);
        fallbackCommand.Parameters.Add(new SqlParameter("@HospCode", SqlDbType.VarChar, Math.Max(2, HospCode.Length)) { Value = HospCode });
        fallbackCommand.Parameters.Add(new SqlParameter("@Phone", SqlDbType.VarChar, 15) { Value = digits });

        return await ReadPatientsAsync(fallbackCommand, cancellationToken);
    }

    private async Task<bool> HasPhoneDigitsColumnAsync(
        SqlConnection connection,
        CancellationToken cancellationToken)
    {
        var cacheKey = $"{connection.DataSource}|{connection.Database}";
        if (PhoneDigitsColumnCache.TryGetValue(cacheKey, out var cached))
            return cached;

        const string checkSql = """
            SELECT CASE WHEN COL_LENGTH('dbo.PMCPTNT', 'PTNTMOBL_DIGITS') IS NOT NULL THEN 1 ELSE 0 END
            """;

        await using var checkCmd = new SqlCommand(checkSql, connection);
        var result = Convert.ToInt32(await checkCmd.ExecuteScalarAsync(cancellationToken)) == 1;
        PhoneDigitsColumnCache.TryAdd(cacheKey, result);
        return result;
    }

    public static string FormatHyphenatedPhone(string? normalizedPhone) =>
        FormatGroupedPhone(normalizedPhone, '-');

    public static string FormatSpaceSeparatedPhone(string? normalizedPhone) =>
        FormatGroupedPhone(normalizedPhone, ' ');

    private static string FormatGroupedPhone(string? normalizedPhone, char separator)
    {
        var digits = IplusPhone.NormalizeDigits(normalizedPhone);

        return digits.Length switch
        {
            11 => $"{digits[..3]}{separator}{digits[3..7]}{separator}{digits[7..]}",
            10 => $"{digits[..3]}{separator}{digits[3..6]}{separator}{digits[6..]}",
            _ => digits
        };
    }

    public async Task<MobileReceiptInsertResult> CreateMobileReceiptAsync(
        MobileReceiptInsertCommand command,
        CancellationToken cancellationToken)
    {
        const string acquireLockSql = """
            DECLARE @LockResult INT;
            EXEC @LockResult = sys.sp_getapplock
                @Resource = @LockResource,
                @LockMode = 'Exclusive',
                @LockOwner = 'Transaction',
                @LockTimeout = 10000;
            SELECT @LockResult;
            """;

        const string checkDuplicateSql = """
            SELECT TOP (1) STATUS
            FROM dbo.UNTACT WITH (UPDLOCK, HOLDLOCK)
            WHERE HOSPCODE = @HospCode
              AND REGDATE = @RegDate
              AND PTNTIDNO = @ChartNo
              AND STATUS <> 9
            ORDER BY UNTACT_ID DESC
            """;

        const string nextWaitNoSql = """
            SELECT ISNULL(MAX(WAITNUM), 0) + 1
            FROM dbo.UNTACT WITH (UPDLOCK, HOLDLOCK)
            WHERE HOSPCODE = @HospCode
              AND REGDATE = @RegDate
            """;

        const string insertSql = """
            INSERT INTO dbo.UNTACT (
                HOSPCODE, PTNTIDNO, REGDATE, REGTIME, STATUS,
                REGDATETIME, USERID, PTNTNAME, RESVMEMO, RESVMITEM,
                RESVDOCT, PTNTMOBL, PTNTTYPE, WAITNUM, ISCALLED,
                CALLMSG, CALLEDDATE, MODIFYDATE
            )
            OUTPUT INSERTED.UNTACT_ID
            VALUES (
                @HospCode, @ChartNo, @RegDate, @RegTime, 0,
                SYSDATETIME(), @UserId, @PatientName, @ResvMemo, @ResvMItem,
                '', @PtnMobl, 'EXISTING', @WaitNum, 0,
                '', NULL, SYSDATETIME()
            )
            """;

        const string saveQuestionnaireSql = """
            IF NOT EXISTS (
                SELECT 1 FROM dbo.EMRDATA WITH (UPDLOCK, HOLDLOCK)
                WHERE HOSPCODE = @HospCode AND DocDate = @DocDate
                  AND PTNTIDNO = @ChartNo AND BCODE = 'CC'
            )
            BEGIN
                INSERT INTO dbo.EMRDATA
                    (HOSPCODE, DocDate, PTNTIDNO, BCODE, BMEMO, DocNum,
                     Reg_Date, Reg_User, Modify_Date, Modify_User)
                VALUES
                    (@HospCode, @DocDate, @ChartNo, 'CC', @Memo, 0,
                     GETDATE(), @User, GETDATE(), @User)
            END
            ELSE
            BEGIN
                UPDATE dbo.EMRDATA
                SET BMEMO = CASE WHEN BMEMO IS NULL OR BMEMO = '' THEN @Memo
                                 ELSE BMEMO + CHAR(13) + CHAR(10) + @Memo END,
                    Modify_Date = GETDATE(), Modify_User = @User
                WHERE HOSPCODE = @HospCode AND DocDate = @DocDate
                  AND PTNTIDNO = @ChartNo AND BCODE = 'CC'
            END
            """;

        await using var connection = connectionFactory.CreateConnection();
        await connection.OpenAsync(cancellationToken);

        await using var transaction = (SqlTransaction)await connection.BeginTransactionAsync(cancellationToken);
        var writingQuestionnaire = false;

        try
        {
            await using (var lockCmd = new SqlCommand(acquireLockSql, connection, transaction))
            {
                var lockResource = $"UntactReceipt:{HospCode}:{command.RegDate}";
                lockCmd.Parameters.Add(new SqlParameter("@LockResource", SqlDbType.NVarChar, 100) { Value = lockResource });
                var lockResult = Convert.ToInt32(await lockCmd.ExecuteScalarAsync(cancellationToken));
                if (lockResult < 0)
                {
                    throw new InvalidOperationException($"Failed to acquire receipt application lock (code {lockResult}).");
                }
            }

            await using (var dupCmd = new SqlCommand(checkDuplicateSql, connection, transaction))
            {
                dupCmd.Parameters.Add(new SqlParameter("@HospCode", SqlDbType.VarChar, Math.Max(2, HospCode.Length)) { Value = HospCode });
                dupCmd.Parameters.Add(new SqlParameter("@RegDate", SqlDbType.VarChar, 10) { Value = command.RegDate });
                dupCmd.Parameters.Add(new SqlParameter("@ChartNo", SqlDbType.VarChar, 13) { Value = command.ChartNo });

                var existingStatusObj = await dupCmd.ExecuteScalarAsync(cancellationToken);
                if (existingStatusObj is not null && existingStatusObj != DBNull.Value)
                {
                    var existingStatus = Convert.ToInt32(existingStatusObj);
                    await transaction.CommitAsync(cancellationToken);
                    return new MobileReceiptInsertResult(
                        AlreadyExists: true,
                        ReceiptId: 0,
                        WaitNo: 0,
                        ExistingStatus: existingStatus);
                }
            }

            int waitNo;
            await using (var waitCmd = new SqlCommand(nextWaitNoSql, connection, transaction))
            {
                waitCmd.Parameters.Add(new SqlParameter("@HospCode", SqlDbType.VarChar, Math.Max(2, HospCode.Length)) { Value = HospCode });
                waitCmd.Parameters.Add(new SqlParameter("@RegDate", SqlDbType.VarChar, 10) { Value = command.RegDate });

                waitNo = Convert.ToInt32(await waitCmd.ExecuteScalarAsync(cancellationToken));
            }

            long receiptId;
            await using (var insertCmd = new SqlCommand(insertSql, connection, transaction))
            {
                insertCmd.Parameters.Add(new SqlParameter("@HospCode", SqlDbType.VarChar, Math.Max(2, HospCode.Length)) { Value = HospCode });
                insertCmd.Parameters.Add(new SqlParameter("@ChartNo", SqlDbType.VarChar, 13) { Value = command.ChartNo });
                insertCmd.Parameters.Add(new SqlParameter("@RegDate", SqlDbType.VarChar, 10) { Value = command.RegDate });
                insertCmd.Parameters.Add(new SqlParameter("@RegTime", SqlDbType.VarChar, 5) { Value = command.RegTime });
                insertCmd.Parameters.Add(new SqlParameter("@UserId", SqlDbType.VarChar, 20) { Value = options.Value.EffectiveReceiptUserId });
                insertCmd.Parameters.Add(new SqlParameter("@PatientName", SqlDbType.NVarChar, 50) { Value = command.PatientName });
                insertCmd.Parameters.Add(new SqlParameter("@ResvMemo", SqlDbType.NVarChar, 500) { Value = command.Symptom });
                insertCmd.Parameters.Add(new SqlParameter("@ResvMItem", SqlDbType.NVarChar, 50) { Value = command.DepartmentName });
                insertCmd.Parameters.Add(new SqlParameter("@PtnMobl", SqlDbType.VarChar, 15) { Value = command.MobileNo });
                insertCmd.Parameters.Add(new SqlParameter("@WaitNum", SqlDbType.Int) { Value = waitNo });

                receiptId = Convert.ToInt64(await insertCmd.ExecuteScalarAsync(cancellationToken));
            }

            if (!string.IsNullOrWhiteSpace(command.QuestionnaireMemo))
            {
                writingQuestionnaire = true;
                await using var memoCmd = new SqlCommand(saveQuestionnaireSql, connection, transaction);
                memoCmd.Parameters.Add(new SqlParameter("@HospCode", SqlDbType.VarChar, Math.Max(2, HospCode.Length)) { Value = HospCode });
                memoCmd.Parameters.Add(new SqlParameter("@DocDate", SqlDbType.VarChar, 10) { Value = command.RegDate });
                memoCmd.Parameters.Add(new SqlParameter("@ChartNo", SqlDbType.VarChar, 13) { Value = command.ChartNo });
                memoCmd.Parameters.Add(new SqlParameter("@Memo", SqlDbType.NVarChar, -1) { Value = command.QuestionnaireMemo });
                memoCmd.Parameters.Add(new SqlParameter("@User", SqlDbType.NVarChar, 20) { Value = "모바일" });
                await memoCmd.ExecuteNonQueryAsync(cancellationToken);
            }

            await transaction.CommitAsync(cancellationToken);
            return new MobileReceiptInsertResult(AlreadyExists: false, ReceiptId: receiptId, WaitNo: waitNo);
        }
        catch (SqlException ex) when (!writingQuestionnaire && ex.Number is (2601 or 2627))
        {
            await transaction.RollbackAsync(cancellationToken);
            return new MobileReceiptInsertResult(AlreadyExists: true, ReceiptId: 0, WaitNo: 0, ExistingStatus: null);
        }
    }

    private static async Task<IReadOnlyList<IplusPatient>> ReadPatientsAsync(
        SqlCommand command,
        CancellationToken cancellationToken)
    {
        var results = new List<IplusPatient>();
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        while (await reader.ReadAsync(cancellationToken))
        {
            var chartNo = reader.IsDBNull(0) ? "" : (Convert.ToString(reader.GetValue(0)) ?? "").Trim();
            var name = reader.IsDBNull(1) ? "" : (Convert.ToString(reader.GetValue(1)) ?? "").Trim();
            var birthDate = reader.IsDBNull(2) ? "" : (Convert.ToString(reader.GetValue(2)) ?? "").Trim();
            var rawPhone = reader.IsDBNull(3) ? "" : (Convert.ToString(reader.GetValue(3)) ?? "");
            var phone = IplusPhone.NormalizeDigits(rawPhone);
            results.Add(new IplusPatient(chartNo, name, birthDate, phone));
        }

        return results;
    }
}
