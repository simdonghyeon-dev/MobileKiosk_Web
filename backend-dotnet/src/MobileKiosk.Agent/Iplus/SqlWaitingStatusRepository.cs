using System.Data;
using System.Data.SqlClient;
using Microsoft.Extensions.Options;
using MobileKiosk.Shared.Relay;

namespace MobileKiosk.Agent.Iplus;

public sealed class SqlWaitingStatusRepository(
    IOptions<IplusOptions> options,
    TimeProvider clock,
    IIplusConnectionFactory connectionFactory) : IWaitingStatusRepository
{
    public async Task<IReadOnlyList<WaitingStatusItem>> GetWaitingStatusAsync(
        string ykiho,
        string normalizedPhone,
        CancellationToken cancellationToken)
    {
        var digits = IplusPhone.NormalizeDigits(normalizedPhone);
        if (string.IsNullOrEmpty(digits))
            return [];

        const string sql = """
            SELECT
                r.PTNTNAME,
                r.WAITNUM,
                r.RESVMITEM,
                r.RESVDOCT,
                r.REGTIME,
                r.STATUS,
                r.ISCALLED,
                r.CALLMSG,
                (
                    SELECT COUNT(1)
                    FROM dbo.UNTACT w
                    WHERE w.HOSPCODE = r.HOSPCODE
                      AND w.REGDATE = r.REGDATE
                      AND w.RESVMITEM = r.RESVMITEM
                      AND w.STATUS IN (0, 1)
                      AND (
                          w.REGDATETIME < r.REGDATETIME
                          OR (w.REGDATETIME = r.REGDATETIME AND w.UNTACT_ID < r.UNTACT_ID)
                      )
                ) AS AHEAD_COUNT
            FROM dbo.UNTACT r
            WHERE r.HOSPCODE = @HospCode
              AND r.REGDATE = @RegDate
              AND r.PTNTMOBL = @PtnMobl
              AND r.STATUS NOT IN (4, 9)
            ORDER BY r.REGDATETIME ASC, r.UNTACT_ID ASC
            """;

        var regDate = KoreaTime.Now(clock).ToString("yyyy-MM-dd");

        await using var connection = connectionFactory.CreateConnection();
        await connection.OpenAsync(cancellationToken);

        await using var command = new SqlCommand(sql, connection);
        var hospCode = options.Value.EffectiveHospCode;
        command.Parameters.Add(new SqlParameter("@HospCode", SqlDbType.VarChar, Math.Max(2, hospCode.Length)) { Value = hospCode });
        command.Parameters.Add(new SqlParameter("@RegDate", SqlDbType.VarChar, 10) { Value = regDate });
        command.Parameters.Add(new SqlParameter("@PtnMobl", SqlDbType.VarChar, 15) { Value = digits });

        var items = new List<WaitingStatusItem>();
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        while (await reader.ReadAsync(cancellationToken))
        {
            var patientName = reader.IsDBNull(0) ? "" : (Convert.ToString(reader.GetValue(0)) ?? "").Trim();
            var waitNo = reader.IsDBNull(1) ? 0 : Convert.ToInt32(reader.GetValue(1));
            var rawDept = reader.IsDBNull(2) ? "" : (Convert.ToString(reader.GetValue(2)) ?? "").Trim();
            var doctorName = reader.IsDBNull(3) ? "" : (Convert.ToString(reader.GetValue(3)) ?? "").Trim();
            var regTime = reader.IsDBNull(4) ? "" : (Convert.ToString(reader.GetValue(4)) ?? "").Trim();
            var statusCode = reader.IsDBNull(5) ? 0 : Convert.ToInt32(reader.GetValue(5));
            var isCalledFlag = !reader.IsDBNull(6) && Convert.ToBoolean(reader.GetValue(6));
            var callMsg = reader.IsDBNull(7) ? "" : (Convert.ToString(reader.GetValue(7)) ?? "").Trim();
            var aheadCount = reader.IsDBNull(8) ? 0 : Convert.ToInt32(reader.GetValue(8));

            items.Add(MapRow(patientName, waitNo, rawDept, doctorName, regTime, statusCode, isCalledFlag, callMsg, aheadCount));
        }

        return items;
    }

    internal static WaitingStatusItem MapRow(
        string patientName,
        int waitNo,
        string rawDept,
        string? doctorName,
        string? regTime,
        int statusCode,
        bool isCalledFlag,
        string callMsg,
        int aheadCount)
    {
        var departmentName = string.IsNullOrWhiteSpace(rawDept) ? "진료실" : rawDept;
        var isInProgress = statusCode == 3;
        var isCalled = !isInProgress && (statusCode == 2 || isCalledFlag);

        var waitingOrder = (isCalled || isInProgress) ? 0 : Math.Max(0, aheadCount) + 1;
        var status = statusCode switch
        {
            3 => "진료중",
            2 => "호출됨",
            _ when isCalled => "호출됨",
            1 => "진료대기",
            0 => "대기중",
            _ => "진행중"
        };

        string? callMessage = isCalled
            ? (!string.IsNullOrWhiteSpace(callMsg) ? callMsg : $"{departmentName}로 입장해 주세요.")
            : null;

        return new WaitingStatusItem
        {
            PatientName = patientName,
            WaitNo = waitNo,
            WaitingOrder = waitingOrder,
            DepartmentName = departmentName,
            DoctorName = string.IsNullOrWhiteSpace(doctorName) ? null : doctorName.Trim(),
            ReceiptTime = string.IsNullOrWhiteSpace(regTime) ? null : regTime.Trim(),
            Status = status,
            IsCalled = isCalled,
            CallMessage = callMessage
        };
    }
}
