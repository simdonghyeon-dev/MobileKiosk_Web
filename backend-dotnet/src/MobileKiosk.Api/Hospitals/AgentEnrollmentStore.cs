using System.Text.Json;

namespace MobileKiosk.Api.Hospitals;

internal sealed class AgentEnrollmentStore : IDisposable
{
    private readonly string path;
    private readonly FileStream ownershipLock;
    private static readonly JsonSerializerOptions JsonOptions = new() { WriteIndented = true };

    public AgentEnrollmentStore(string path)
    {
        if (string.IsNullOrWhiteSpace(path) || !Path.IsPathFullyQualified(path))
            throw new InvalidOperationException("AgentEnrollment:StatePath must be an absolute path.");

        this.path = path;
        var directory = Path.GetDirectoryName(path);
        if (directory is null || !Directory.Exists(directory))
            throw new InvalidOperationException("Agent enrollment state directory does not exist.");

        ownershipLock = new FileStream(path + ".lock", FileMode.OpenOrCreate, FileAccess.ReadWrite, FileShare.None);
    }

    public EnrollmentState Load()
    {
        if (!File.Exists(path))
            return new EnrollmentState();
        return JsonSerializer.Deserialize<EnrollmentState>(File.ReadAllText(path), JsonOptions)
            ?? throw new InvalidOperationException("Agent enrollment state is invalid.");
    }

    public void Save(EnrollmentState state)
    {
        var temporaryPath = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
        try
        {
            using (var stream = new FileStream(temporaryPath, FileMode.CreateNew, FileAccess.Write, FileShare.None))
            {
                JsonSerializer.Serialize(stream, state, JsonOptions);
                stream.Flush(flushToDisk: true);
            }
            File.Move(temporaryPath, path, overwrite: true);
        }
        finally
        {
            if (File.Exists(temporaryPath))
                File.Delete(temporaryPath);
        }
    }

    public void Dispose() => ownershipLock.Dispose();
}

internal sealed class EnrollmentState
{
    public List<AgentEnrollment> Enrollments { get; set; } = [];
}

internal sealed class AgentEnrollment
{
    public string RegistrationId { get; set; } = "";
    public string Ykiho { get; set; } = "";
    public bool Approved { get; set; }
}
