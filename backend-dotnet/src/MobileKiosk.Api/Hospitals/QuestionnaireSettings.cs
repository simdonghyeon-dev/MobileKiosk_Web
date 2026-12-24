namespace MobileKiosk.Api.Hospitals;

public sealed class QuestionnaireSettings
{
    public bool? Enabled { get; init; }
    public int? Version { get; init; }
    public List<QuestionnaireQuestion?>? Questions { get; init; }

    public static QuestionnaireSettings CreateDefault() => new()
    {
        Enabled = false,
        Version = 1,
        Questions = []
    };

    public bool TryValidate(out string? error)
    {
        if (Enabled is null || Version != 1 || Questions is null)
        {
            error = "사전문진 설정 형식이 올바르지 않습니다.";
            return false;
        }

        if (Enabled == true && Questions.Count == 0)
        {
            error = "사전문진을 사용하려면 문항을 하나 이상 등록해 주세요.";
            return false;
        }

        var questionIds = new HashSet<string>(StringComparer.Ordinal);
        foreach (var question in Questions)
        {
            if (question is null || string.IsNullOrWhiteSpace(question.Id) ||
                !questionIds.Add(question.Id) || string.IsNullOrWhiteSpace(question.Title) ||
                question.Required is null || question.Options is null ||
                question.Type is not ("single" or "multiple" or "text"))
            {
                error = "사전문진 문항 형식 또는 식별자가 올바르지 않습니다.";
                return false;
            }

            var optionIds = new HashSet<string>(StringComparer.Ordinal);
            var labels = new HashSet<string>(StringComparer.Ordinal);
            if (question.Type != "text" && question.Options.Count < 2)
            {
                error = "선택형 문항에는 선택지를 두 개 이상 등록해 주세요.";
                return false;
            }

            foreach (var option in question.Options)
            {
                if (option is null || option.Id is null || option.Label is null)
                {
                    error = "사전문진 선택지 형식이 올바르지 않습니다.";
                    return false;
                }

                if (question.Type != "text" &&
                    (string.IsNullOrWhiteSpace(option.Id) || !optionIds.Add(option.Id) ||
                     string.IsNullOrWhiteSpace(option.Label) || !labels.Add(option.Label.Trim())))
                {
                    error = "선택지 식별자와 내용은 비어 있거나 중복될 수 없습니다.";
                    return false;
                }
            }
        }

        error = null;
        return true;
    }
}

public sealed class QuestionnaireQuestion
{
    public string? Id { get; init; }
    public string? Title { get; init; }
    public string? Type { get; init; }
    public bool? Required { get; init; }
    public List<QuestionnaireOption?>? Options { get; init; }
}

public sealed class QuestionnaireOption
{
    public string? Id { get; init; }
    public string? Label { get; init; }
}
