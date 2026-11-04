package com.mdkiosk.backend.repository;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.ConnectionCallback;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import java.sql.Types;
import com.mdkiosk.backend.service.KioskSettingsService;

@Repository
public class KioskReceiptRepository {
    private final JdbcTemplate jdbc;
    private final String userId;
    private final KioskSettingsService settingsService;

    public KioskReceiptRepository(JdbcTemplate jdbc,
            @Value("${app.receipt-user-id:}") String userId,
            KioskSettingsService settingsService) {
        this.jdbc = jdbc;
        this.userId = userId;
        this.settingsService = settingsService;
    }

    // No reservation selection is currently available: use the procedure's empty values.
    public int save(String chartNo, String patientName, String memo) {
        Integer result = jdbc.execute((ConnectionCallback<Integer>) connection -> {
            try (var call = connection.prepareCall("{call dbo.sp_Save_Kiosk(?,?,?,?,?,?,?,?,?,?,?,?,?)}")) {
                call.setString(1, chartNo);
                String configuredUser = settingsService.get().receiptUserId();
                call.setString(2, configuredUser.isBlank() ? userId : configuredUser);
                call.setString(3, patientName);
                call.setString(4, ""); // RESVNUM
                call.setString(5, ""); // RESVTME
                call.setString(6, memo);
                for (int index = 7; index <= 12; index++) call.setString(index, "");
                call.registerOutParameter(13, Types.INTEGER);
                call.execute();
                int code = call.getInt(13);
                return call.wasNull() ? -1 : code;
            }
        });
        return result == null ? -1 : result;
    }
}
