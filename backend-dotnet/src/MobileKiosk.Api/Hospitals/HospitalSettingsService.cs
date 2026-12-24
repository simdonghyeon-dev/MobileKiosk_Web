using System.Collections.Concurrent;
using System.Globalization;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;

namespace MobileKiosk.Api.Hospitals;

public sealed partial class HospitalSettingsService
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
    {
        WriteIndented = true
    };

    private static readonly HashSet<string> AllowedThemeColors = new(StringComparer.Ordinal)
    {
        "orange", "green", "blue", "purple"
    };

    private static readonly HashSet<string> AllowedPatientTypes = new(StringComparer.Ordinal)
    {
        "ALL", "EXISTING_ONLY"
    };

    private static readonly TimeZoneInfo KstTimeZone = ResolveKstTimeZone();
    private const string LegacyQuestionnaireRevision = "legacy-v1";
    private const string DefaultThemeColor = "orange";
    private const string DefaultOpenTime = "09:00";
    private const string DefaultCloseTime = "17:30";
    private const string DefaultPatientType = "EXISTING_ONLY";

    private readonly string directoryPath;
    private readonly string directoryPathWithSeparator;
    private readonly TimeProvider clock;
    private readonly ConcurrentDictionary<string, Lock> fileLocks = new(StringComparer.OrdinalIgnoreCase);

    public HospitalSettingsService(
        IConfiguration configuration,
        IHostEnvironment environment,
        TimeProvider clock)
    {
        this.clock = clock;

        var configuredPath = configuration["HospitalSettings:DirectoryPath"]?.Trim();
        var resolvedPath = string.IsNullOrWhiteSpace(configuredPath)
            ? Path.Combine(environment.ContentRootPath, "data", "hospital-settings")
            : Path.IsPathFullyQualified(configuredPath)
                ? configuredPath
                : Path.Combine(environment.ContentRootPath, configuredPath);

        directoryPath = Path.GetFullPath(resolvedPath);
        directoryPathWithSeparator = directoryPath.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar)
            + Path.DirectorySeparatorChar;

        Directory.CreateDirectory(directoryPath);
    }

    public HospitalSettingsResponse GetSettings(PublicHospitalInfo hospital)
    {
        var ykiho = ValidateAndGetSafeYkiho(hospital.Ykiho);
        var targetPath = ResolveSafeFilePath(ykiho);
        var fileLock = GetFileLock(ykiho);

        StoredHospitalSettings? stored;
        lock (fileLock)
        {
            stored = ReadStoredSettings(targetPath);
        }

        var normalized = NormalizeStoredOrDefault(hospital, stored);
        return BuildResponse(hospital, normalized);
    }

    public bool TryUpdateSettings(
        PublicHospitalInfo hospital,
        UpdateHospitalSettingsRequest? request,
        out HospitalSettingsResponse? response,
        out string? errorMessage)
    {
        response = null;
        if (request is null)
        {
            errorMessage = "요청 본문이 비어 있습니다.";
            return false;
        }

        var hospitalName = request.HospitalName?.Trim() ?? "";
        if (string.IsNullOrWhiteSpace(hospitalName) || hospitalName.Length > 100)
        {
            errorMessage = "병원명은 1자 이상 100자 이내로 입력해 주세요.";
            return false;
        }

        var themeColor = request.ThemeColor?.Trim() ?? "";
        if (!AllowedThemeColors.Contains(themeColor))
        {
            errorMessage = "지원하지 않는 테마 색상입니다.";
            return false;
        }

        var noticeMessage = request.NoticeMessage?.Trim() ?? "";
        if (noticeMessage.Length > 500)
        {
            errorMessage = "공지사항은 500자 이내로 입력해 주세요.";
            return false;
        }

        var openTime = request.OpenTime?.Trim() ?? "";
        if (!Time24HourRegex().IsMatch(openTime))
        {
            errorMessage = "오픈 시간 형식이 올바르지 않습니다. (HH:mm)";
            return false;
        }

        var closeTime = request.CloseTime?.Trim() ?? "";
        if (!Time24HourRegex().IsMatch(closeTime))
        {
            errorMessage = "마감 시간 형식이 올바르지 않습니다. (HH:mm)";
            return false;
        }

        var patientType = request.PatientType?.Trim() ?? "";
        if (!AllowedPatientTypes.Contains(patientType))
        {
            errorMessage = "지원하지 않는 접수 대상 환자 구분입니다.";
            return false;
        }

        if (request.HasQuestionnaire && request.Questionnaire is null)
        {
            errorMessage = "사전문진 설정은 null일 수 없습니다.";
            return false;
        }

        if (request.Questionnaire is not null && !request.Questionnaire.TryValidate(out errorMessage))
            return false;

        var stored = new StoredHospitalSettings
        {
            HospitalName = hospitalName,
            ThemeColor = themeColor,
            NoticeMessage = noticeMessage,
            ReceiptEnabled = request.ReceiptEnabled ?? true,
            OpenTime = openTime,
            CloseTime = closeTime,
            PatientType = patientType
        };

        var ykiho = ValidateAndGetSafeYkiho(hospital.Ykiho);
        var targetPath = ResolveSafeFilePath(ykiho);
        var fileLock = GetFileLock(ykiho);

        lock (fileLock)
        {
            var existing = ReadStoredSettings(targetPath);
            var previousQuestionnaire = existing?.Questionnaire ?? QuestionnaireSettings.CreateDefault();
            stored.Questionnaire = request.HasQuestionnaire ? request.Questionnaire! : previousQuestionnaire;
            stored.QuestionnaireRevision = JsonSerializer.Serialize(stored.Questionnaire, JsonOptions) ==
                                           JsonSerializer.Serialize(previousQuestionnaire, JsonOptions)
                ? existing?.QuestionnaireRevision ?? LegacyQuestionnaireRevision
                : Guid.NewGuid().ToString("N");
            SaveAtomically(targetPath, stored);
        }

        errorMessage = null;
        response = BuildResponse(hospital, stored);
        return true;
    }

    private HospitalSettingsResponse BuildResponse(PublicHospitalInfo hospital, StoredHospitalSettings settings)
    {
        var kstNow = TimeZoneInfo.ConvertTime(clock.GetUtcNow(), KstTimeZone);
        var serverTime = kstNow.ToString("yyyy-MM-dd'T'HH:mm:sszzz", CultureInfo.InvariantCulture);

        bool isOpenNow;
        string? closedReason;

        if (!hospital.Enabled)
        {
            isOpenNow = false;
            closedReason = "비활성화된 병원입니다.";
        }
        else if (!settings.ReceiptEnabled)
        {
            isOpenNow = false;
            closedReason = "현재 모바일 접수가 마감되었습니다.";
        }
        else
        {
            var nowMinutes = kstNow.Hour * 60 + kstNow.Minute;
            var openMinutes = ParseMinutes(settings.OpenTime);
            var closeMinutes = ParseMinutes(settings.CloseTime);

            var inRange = openMinutes <= closeMinutes
                ? nowMinutes >= openMinutes && nowMinutes <= closeMinutes
                : nowMinutes >= openMinutes || nowMinutes <= closeMinutes;

            if (!inRange)
            {
                isOpenNow = false;
                closedReason = $"모바일 접수 가능 시간은 {settings.OpenTime} ~ {settings.CloseTime} 입니다.";
            }
            else
            {
                isOpenNow = true;
                closedReason = null;
            }
        }

        return new HospitalSettingsResponse
        {
            Ykiho = hospital.Ykiho,
            HospitalName = settings.HospitalName,
            ThemeColor = settings.ThemeColor,
            NoticeMessage = settings.NoticeMessage,
            ReceiptEnabled = settings.ReceiptEnabled,
            OpenTime = settings.OpenTime,
            CloseTime = settings.CloseTime,
            PatientType = settings.PatientType,
            Questionnaire = settings.Questionnaire,
            QuestionnaireRevision = settings.QuestionnaireRevision,
            IsOpenNow = isOpenNow,
            ClosedReason = closedReason,
            ServerTime = serverTime
        };
    }

    private static StoredHospitalSettings NormalizeStoredOrDefault(
        PublicHospitalInfo hospital,
        StoredHospitalSettings? stored)
    {
        if (stored is null)
        {
            return new StoredHospitalSettings
            {
                HospitalName = hospital.Name,
                ThemeColor = DefaultThemeColor,
                NoticeMessage = "",
                ReceiptEnabled = true,
                OpenTime = DefaultOpenTime,
                CloseTime = DefaultCloseTime,
                PatientType = DefaultPatientType
            };
        }

        var hospitalName = string.IsNullOrWhiteSpace(stored.HospitalName)
            ? hospital.Name
            : stored.HospitalName.Trim();
        var noticeMessage = stored.NoticeMessage?.Trim() ?? "";
        if (noticeMessage.Length > 500)
            noticeMessage = noticeMessage[..500];

        return new StoredHospitalSettings
        {
            HospitalName = hospitalName,
            ThemeColor = NormalizeAllowedValue(stored.ThemeColor, AllowedThemeColors, DefaultThemeColor),
            NoticeMessage = noticeMessage,
            ReceiptEnabled = stored.ReceiptEnabled,
            OpenTime = NormalizeTime(stored.OpenTime, DefaultOpenTime),
            CloseTime = NormalizeTime(stored.CloseTime, DefaultCloseTime),
            PatientType = NormalizeAllowedValue(stored.PatientType, AllowedPatientTypes, DefaultPatientType),
            Questionnaire = stored.Questionnaire,
            QuestionnaireRevision = stored.QuestionnaireRevision
        };
    }

    private static string NormalizeAllowedValue(string? value, HashSet<string> allowedValues, string fallback)
    {
        var normalized = value?.Trim() ?? "";
        return allowedValues.Contains(normalized) ? normalized : fallback;
    }

    private static string NormalizeTime(string? value, string fallback)
    {
        var normalized = value?.Trim() ?? "";
        return Time24HourRegex().IsMatch(normalized) ? normalized : fallback;
    }

    private static StoredHospitalSettings? ReadStoredSettings(string path)
    {
        if (!File.Exists(path))
            return null;

        var stored = JsonSerializer.Deserialize<StoredHospitalSettings>(File.ReadAllText(path), JsonOptions)
            ?? throw new InvalidDataException("병원 설정 파일이 비어 있습니다.");
        if (stored.Questionnaire is null || !stored.Questionnaire.TryValidate(out _))
            throw new InvalidDataException("저장된 사전문진 설정 형식이 올바르지 않습니다.");
        if (string.IsNullOrWhiteSpace(stored.QuestionnaireRevision))
            throw new InvalidDataException("저장된 사전문진 개정 식별자가 올바르지 않습니다.");
        return stored;
    }

    private static void SaveAtomically(string targetPath, StoredHospitalSettings stored)
    {
        var tempPath = $"{targetPath}.{Guid.NewGuid():N}.tmp";
        try
        {
            using (var stream = new FileStream(tempPath, FileMode.CreateNew, FileAccess.Write, FileShare.None))
            {
                JsonSerializer.Serialize(stream, stored, JsonOptions);
                stream.Flush(flushToDisk: true);
            }

            File.Move(tempPath, targetPath, overwrite: true);
        }
        finally
        {
            if (File.Exists(tempPath))
                File.Delete(tempPath);
        }
    }

    private static string ValidateAndGetSafeYkiho(string ykiho)
    {
        var trimmed = ykiho?.Trim() ?? "";
        if (!SafeYkihoRegex().IsMatch(trimmed))
            throw new InvalidOperationException("유효하지 않은 요양기관번호 형식입니다.");
        return trimmed;
    }

    private Lock GetFileLock(string ykiho) => fileLocks.GetOrAdd(ykiho, static _ => new Lock());

    private string ResolveSafeFilePath(string safeYkiho)
    {
        var fullPath = Path.GetFullPath(Path.Combine(directoryPath, $"{safeYkiho}.json"));
        var comparison = OperatingSystem.IsWindows()
            ? StringComparison.OrdinalIgnoreCase
            : StringComparison.Ordinal;

        if (!fullPath.StartsWith(directoryPathWithSeparator, comparison))
            throw new InvalidOperationException("잘못된 병원 설정 파일 경로입니다.");

        return fullPath;
    }

    private static int ParseMinutes(string hhmm)
    {
        var hour = int.Parse(hhmm.AsSpan(0, 2), CultureInfo.InvariantCulture);
        var minute = int.Parse(hhmm.AsSpan(3, 2), CultureInfo.InvariantCulture);
        return (hour * 60) + minute;
    }

    private static TimeZoneInfo ResolveKstTimeZone()
    {
        foreach (var id in new[] { "Asia/Seoul", "Korea Standard Time" })
        {
            try
            {
                return TimeZoneInfo.FindSystemTimeZoneById(id);
            }
            catch (TimeZoneNotFoundException)
            {
            }
            catch (InvalidTimeZoneException)
            {
            }
        }

        return TimeZoneInfo.CreateCustomTimeZone(
            "KST",
            TimeSpan.FromHours(9),
            "Korea Standard Time",
            "Korea Standard Time");
    }

    [GeneratedRegex(@"^[A-Za-z0-9_-]{1,64}$")]
    private static partial Regex SafeYkihoRegex();

    [GeneratedRegex(@"^(?:[01]\d|2[0-3]):[0-5]\d$")]
    private static partial Regex Time24HourRegex();
}

public sealed class UpdateHospitalSettingsRequest
{
    public string? HospitalName { get; init; }
    public string? ThemeColor { get; init; }
    public string? NoticeMessage { get; init; }
    public bool? ReceiptEnabled { get; init; }
    public string? OpenTime { get; init; }
    public string? CloseTime { get; init; }
    public string? PatientType { get; init; }
    private QuestionnaireSettings? questionnaire;
    public QuestionnaireSettings? Questionnaire
    {
        get => questionnaire;
        init
        {
            questionnaire = value;
            HasQuestionnaire = true;
        }
    }

    [JsonIgnore]
    public bool HasQuestionnaire { get; private set; }
}

public sealed class HospitalSettingsResponse
{
    public string Ykiho { get; init; } = "";
    public string HospitalName { get; init; } = "";
    public string ThemeColor { get; init; } = "orange";
    public string NoticeMessage { get; init; } = "";
    public bool ReceiptEnabled { get; init; } = true;
    public string OpenTime { get; init; } = "09:00";
    public string CloseTime { get; init; } = "17:30";
    public string PatientType { get; init; } = "EXISTING_ONLY";
    public QuestionnaireSettings Questionnaire { get; init; } = QuestionnaireSettings.CreateDefault();
    public string QuestionnaireRevision { get; init; } = "legacy-v1";
    public bool IsOpenNow { get; init; }
    public string? ClosedReason { get; init; }
    public string ServerTime { get; init; } = "";
}

internal sealed class StoredHospitalSettings
{
    public string HospitalName { get; set; } = "";
    public string ThemeColor { get; set; } = "orange";
    public string NoticeMessage { get; set; } = "";
    public bool ReceiptEnabled { get; set; } = true;
    public string OpenTime { get; set; } = "09:00";
    public string CloseTime { get; set; } = "17:30";
    public string PatientType { get; set; } = "EXISTING_ONLY";
    public QuestionnaireSettings Questionnaire { get; set; } = QuestionnaireSettings.CreateDefault();
    public string QuestionnaireRevision { get; set; } = "legacy-v1";
}
