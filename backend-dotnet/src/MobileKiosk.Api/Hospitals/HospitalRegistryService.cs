using System.Security.Cryptography;
using System.Text;

namespace MobileKiosk.Api.Hospitals;

public sealed class HospitalRegistryService : IDisposable
{
    private readonly Dictionary<string, HospitalConfig> hospitals = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, AgentRegistration> registrations = new(StringComparer.OrdinalIgnoreCase);
    private readonly object gate = new();
    private readonly AgentEnrollmentStore? store;
    private EnrollmentState state = new();

    public HospitalRegistryService(IConfiguration configuration)
    {
        var configured = configuration.GetSection("Hospitals").Get<List<HospitalConfig>>() ?? [];
        foreach (var entry in configured)
        {
            var ykiho = NormalizeYkiho(entry.Ykiho);
            if (string.IsNullOrEmpty(ykiho))
                continue;
            hospitals[ykiho] = new HospitalConfig
            {
                Ykiho = ykiho,
                Name = entry.Name.Trim(),
                AgentKey = entry.AgentKey.Trim(),
                AdminPin = entry.AdminPin?.Trim() ?? "",
                Enabled = entry.Enabled
            };
        }

        var configuredRegistrations = configuration.GetSection("AgentRegistrations").Get<List<AgentRegistration>>() ?? [];
        foreach (var entry in configuredRegistrations)
        {
            var id = entry.Id?.Trim() ?? "";
            var key = entry.AgentKey?.Trim() ?? "";
            if (id.Length == 0 || key.Length == 0)
                throw new InvalidOperationException("Agent registration IDs and keys must be nonempty and IDs must be unique.");

            var registration = new AgentRegistration
            {
                Id = id,
                Name = entry.Name?.Trim() ?? "",
                AgentKey = key,
                AdminPin = entry.AdminPin?.Trim() ?? "",
                Enabled = entry.Enabled
            };
            if (!registrations.TryAdd(id, registration))
                throw new InvalidOperationException("Agent registration IDs and keys must be nonempty and IDs must be unique.");
        }

        var keys = new HashSet<string>(hospitals.Values.Select(h => h.AgentKey).Where(k => k.Length > 0), StringComparer.Ordinal);
        foreach (var registration in registrations.Values)
        {
            if (!keys.Add(registration.AgentKey))
                throw new InvalidOperationException("Each agent registration must have a unique agent key not used by a configured hospital.");
        }

        if (registrations.Count > 0)
        {
            var enrollmentStore = new AgentEnrollmentStore(configuration["AgentEnrollment:StatePath"] ?? "");
            try
            {
                state = enrollmentStore.Load();
                ValidateState(state);
                store = enrollmentStore;
            }
            catch
            {
                enrollmentStore.Dispose();
                throw;
            }
        }
    }

    public PublicHospitalInfo? FindPublic(string? ykiho)
    {
        var config = FindConfig(ykiho);
        return config is null ? null : new PublicHospitalInfo(config.Ykiho, config.Name, config.Enabled);
    }

    internal HospitalConfig? FindConfig(string? ykiho)
    {
        var normalized = NormalizeYkiho(ykiho);
        lock (gate)
        {
            if (hospitals.TryGetValue(normalized, out var configured))
                return configured;
            var enrollment = state.Enrollments.FirstOrDefault(e => e.Approved &&
                string.Equals(e.Ykiho, normalized, StringComparison.OrdinalIgnoreCase));
            if (enrollment is null || !registrations.TryGetValue(enrollment.RegistrationId, out var registration))
                return null;
            return new HospitalConfig
            {
                Ykiho = enrollment.Ykiho,
                Name = registration.Name,
                AgentKey = registration.AgentKey,
                AdminPin = registration.AdminPin,
                Enabled = registration.Enabled
            };
        }
    }

    internal AgentAuthenticationResult AuthenticateAgent(string? ykiho, string? providedKey)
    {
        var normalized = NormalizeYkiho(ykiho);
        var key = providedKey?.Trim() ?? "";
        if (normalized.Length == 0 || key.Length == 0)
            return AgentAuthenticationResult.Unauthorized;

        lock (gate)
        {
            if (hospitals.TryGetValue(normalized, out var hospital))
                return hospital.Enabled && KeyEquals(key, hospital.AgentKey)
                    ? AgentAuthenticationResult.Authorized : AgentAuthenticationResult.Unauthorized;
            if (normalized.Length > 64 || !normalized.All(char.IsAsciiDigit))
                return AgentAuthenticationResult.Unauthorized;

            var registration = registrations.Values.FirstOrDefault(r => r.Enabled && KeyEquals(key, r.AgentKey));
            if (registration is null)
                return AgentAuthenticationResult.Unauthorized;

            var existing = state.Enrollments.FirstOrDefault(e =>
                string.Equals(e.RegistrationId, registration.Id, StringComparison.OrdinalIgnoreCase));
            if (existing is not null)
            {
                if (!string.Equals(existing.Ykiho, normalized, StringComparison.OrdinalIgnoreCase))
                    return AgentAuthenticationResult.Unauthorized;
                return existing.Approved ? AgentAuthenticationResult.Authorized : AgentAuthenticationResult.PendingApproval;
            }

            if (state.Enrollments.Any(e => string.Equals(e.Ykiho, normalized, StringComparison.OrdinalIgnoreCase)))
                return AgentAuthenticationResult.Unauthorized;

            var next = CopyState();
            next.Enrollments.Add(new AgentEnrollment { RegistrationId = registration.Id, Ykiho = normalized });
            store!.Save(next);
            state = next;
            return AgentAuthenticationResult.PendingApproval;
        }
    }

    public IReadOnlyList<PendingAgentEnrollment> GetPendingEnrollments()
    {
        lock (gate)
            return state.Enrollments.Where(e => !e.Approved && registrations.ContainsKey(e.RegistrationId))
                .Select(e => new PendingAgentEnrollment(e.RegistrationId, registrations[e.RegistrationId].Name, e.Ykiho))
                .ToArray();
    }

    public void ResolveEnrollment(string registrationId, string ykiho, bool approve)
    {
        lock (gate)
        {
            var next = CopyState();
            var entry = next.Enrollments.SingleOrDefault(e => !e.Approved &&
                string.Equals(e.RegistrationId, registrationId, StringComparison.OrdinalIgnoreCase) &&
                string.Equals(e.Ykiho, NormalizeYkiho(ykiho), StringComparison.OrdinalIgnoreCase));
            if (entry is null || !registrations.TryGetValue(entry.RegistrationId, out var registration) || !registration.Enabled)
                throw new InvalidOperationException("No matching pending enrollment for an enabled agent registration.");
            if (approve)
                entry.Approved = true;
            else
                next.Enrollments.Remove(entry);
            store!.Save(next);
            state = next;
        }
    }

    private EnrollmentState CopyState() => new()
    {
        Enrollments = state.Enrollments.Select(e => new AgentEnrollment
            { RegistrationId = e.RegistrationId, Ykiho = e.Ykiho, Approved = e.Approved }).ToList()
    };

    private void ValidateState(EnrollmentState loaded)
    {
        if (loaded.Enrollments is null || loaded.Enrollments.Any(e => e is null ||
            string.IsNullOrWhiteSpace(e.RegistrationId) || string.IsNullOrWhiteSpace(e.Ykiho) ||
            e.Ykiho.Length > 64 || !e.Ykiho.All(char.IsAsciiDigit) || hospitals.ContainsKey(e.Ykiho)) ||
            loaded.Enrollments.Select(e => e.RegistrationId).Distinct(StringComparer.OrdinalIgnoreCase).Count() != loaded.Enrollments.Count ||
            loaded.Enrollments.Select(e => e.Ykiho).Distinct(StringComparer.OrdinalIgnoreCase).Count() != loaded.Enrollments.Count)
            throw new InvalidOperationException("Agent enrollment state contains invalid or conflicting bindings.");
    }

    private static bool KeyEquals(string left, string right) => !string.IsNullOrEmpty(left) && !string.IsNullOrEmpty(right) &&
        CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(left), Encoding.UTF8.GetBytes(right));

    private static string NormalizeYkiho(string? ykiho) => ykiho?.Trim() ?? "";

    public void Dispose() => store?.Dispose();
}
