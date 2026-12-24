using System.Data.SqlClient;
using MD_FW;

namespace MobileKiosk.Agent.Iplus;

public interface IIplusConnectionFactory
{
    SqlConnection CreateConnection();
}

public sealed class IplusConnectionFactory : IIplusConnectionFactory
{
    private static readonly object InitializationLock = new();
    private string? connectionString;

    public SqlConnection CreateConnection()
    {
        lock (InitializationLock)
        {
            if (connectionString is null)
            {
                if (!File.Exists(UserConfig.configfilenameDB))
                    throw new InvalidOperationException("MD_FW DB configuration file was not found.");

                DBConnect.DBID = string.Empty;
                DBConnect.DBPw = string.Empty;
                DBConnect.Initialize();

                var server = DBConnect.Server?.Trim();
                var database = DBConnect.DBName?.Trim();
                var user = DBConnect.DBID;
                var password = DBConnect.DBPw;
                if (string.IsNullOrWhiteSpace(server) || string.IsNullOrWhiteSpace(database) ||
                    string.IsNullOrWhiteSpace(user) || string.IsNullOrEmpty(password))
                {
                    throw new InvalidOperationException("MD_FW DB connection information is incomplete.");
                }

                connectionString = new SqlConnectionStringBuilder
                {
                    DataSource = server,
                    InitialCatalog = database,
                    IntegratedSecurity = false,
                    UserID = user,
                    Password = password
                }.ConnectionString;
            }

            return new SqlConnection(connectionString);
        }
    }
}
