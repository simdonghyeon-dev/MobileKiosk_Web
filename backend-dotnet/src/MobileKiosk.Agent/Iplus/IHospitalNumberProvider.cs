using System.Data.Common;
using System.Data.SqlClient;
using Microsoft.Extensions.Options;

namespace MobileKiosk.Agent.Iplus;

public interface IHospitalNumberProvider
{
    Task<string> GetHospitalNumberAsync(CancellationToken cancellationToken);
}

public sealed class ConfiguredHospitalNumberProvider(IOptions<AgentOptions> options) : IHospitalNumberProvider
{
    public Task<string> GetHospitalNumberAsync(CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        var ykiho = options.Value.Ykiho?.Trim();
        if (string.IsNullOrWhiteSpace(ykiho))
            throw new InvalidOperationException("Agent:Ykiho configuration is required in mock mode.");
        return Task.FromResult(ykiho);
    }
}

public sealed class SqlHospitalNumberProvider(IIplusConnectionFactory connectionFactory) : IHospitalNumberProvider
{
    public async Task<string> GetHospitalNumberAsync(CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        await using var connection = connectionFactory.CreateConnection();
        await connection.OpenAsync(cancellationToken);
        await using var command = new SqlCommand("SELECT HOSPNUM1 FROM dbo.PICHOSPM", connection);
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        return await ReadHospitalNumberAsync(reader, cancellationToken);
    }

    internal static async Task<string> ReadHospitalNumberAsync(DbDataReader reader, CancellationToken cancellationToken)
    {
        if (!await reader.ReadAsync(cancellationToken))
            throw new InvalidOperationException("PICHOSPM does not contain a hospital row.");

        var ykiho = await reader.IsDBNullAsync(0, cancellationToken) ? null : reader.GetString(0).Trim();
        if (string.IsNullOrWhiteSpace(ykiho))
            throw new InvalidOperationException("PICHOSPM.HOSPNUM1 is empty.");

        if (await reader.ReadAsync(cancellationToken))
            throw new InvalidOperationException("PICHOSPM contains more than one hospital row.");

        return ykiho;
    }
}
