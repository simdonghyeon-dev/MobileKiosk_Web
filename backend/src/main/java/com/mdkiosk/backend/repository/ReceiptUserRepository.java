package com.mdkiosk.backend.repository;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.ConnectionCallback;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import java.util.ArrayList;
import java.util.List;

@Repository
public class ReceiptUserRepository {
    public record ReceiptUser(String id, String name) {}
    private final JdbcTemplate jdbc;
    private final String hospitalCode;

    public ReceiptUserRepository(JdbcTemplate jdbc,
            @Value("${app.hospital-code:A1}") String hospitalCode) {
        this.jdbc = jdbc;
        this.hospitalCode = hospitalCode;
    }

    public List<ReceiptUser> findAll() {
        return jdbc.execute((ConnectionCallback<List<ReceiptUser>>) connection -> {
            int isolation = connection.getTransactionIsolation();
            try (var call = connection.prepareCall("{call dbo.sp_Select_UserPart(?,?,?)}")) {
                call.setString(1, hospitalCode);
                call.setString(2, "");
                call.setString(3, "");
                var users = new ArrayList<ReceiptUser>();
                try (var rows = call.executeQuery()) {
                    while (rows.next()) {
                        users.add(new ReceiptUser(rows.getString("코드"), rows.getString("명칭")));
                    }
                }
                return users;
            } finally {
                connection.setTransactionIsolation(isolation);
            }
        });
    }
}
