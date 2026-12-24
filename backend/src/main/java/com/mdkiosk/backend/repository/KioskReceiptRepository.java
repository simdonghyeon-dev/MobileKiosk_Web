package com.mdkiosk.backend.repository;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.ConnectionCallback;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import java.sql.Types;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.util.*;
import java.util.stream.Collectors;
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

    public List<String> findVisitDates(String chartNo) {
        return jdbc.execute((ConnectionCallback<List<String>>) connection -> {
            try (var call = connection.prepareCall("{call dbo.sp_Select_PAOSUNAB_Receipt(?,?)}")) {
                call.setString(1, "A1");
                call.setString(2, chartNo);
                var dates = new ArrayList<String>();
                try (var rows = call.executeQuery()) {
                    while (rows.next()) dates.add(rows.getString("수납일자"));
                }
                return dates;
            }
        });
    }

    public static final List<String> PATIENT_PARAMETERS = List.of(
            "HOSPCODE", "PTNTIDNO", "PTNTNAME", "PTNTENAME", "PTNTRRNF", "PTNTRRNS",
            "PTNTSEXX", "PTNTBITH", "PTNTTELN", "PTNTMOBL", "PTNTZIPF", "PTNTADDR1",
            "PTNTADDR2", "PTNTEMAIL", "PTNTSMSA", "PTNTMAILA", "PTNTAGREE", "PTNTCRM",
            "PTNTPHOTO", "PTNTMAIN", "PTNTSDL", "PTNTROOM", "PTNTDOCT", "PTNTCODI",
            "PTNTLEVL", "PTNTPOINT", "PTNTVISIT", "PTNTVISSUB", "PTNTREMCD", "PTNTREMNM",
            "PTNTFTDT", "PTNTLTDT", "PTNTHUSB", "PTNTDFID", "PTNTGO", "PTNTDANG",
            "PTNTEYE", "PTNTMARRIED", "PTNTLUNAR", "PTNTGRADE", "PTNTTELCHK", "PTNTPREG",
            "PTNTJOB", "PTNTMEMO", "PTNTCHECK", "REGUSER", "ENKEY");

    public String allocateChart(String hospitalCode) {
        return scalar("sp_Save_TMPPTNT", List.of("HOSPCODE"), Map.of("HOSPCODE", hospitalCode));
    }

    public String savePatient(Map<String, Object> parameters) {
        validatePatientParameters(parameters);
        return scalar("sp_Save_PMCPTNT", PATIENT_PARAMETERS, parameters);
    }

    public void validatePatientParameters(Map<String, Object> parameters) {
        if (!parameters.keySet().equals(new HashSet<>(PATIENT_PARAMETERS))) {
            throw new IllegalArgumentException("환자 저장 프로시저의 전체 인자 매핑이 필요합니다.");
        }
    }

    public void saveSignature(String hospitalCode, String chartNo, String date, String time,
                              byte[] signature, String marketingCode) {
        List<String> names = List.of("HOSPCODE", "REGDATE", "PTNTIDNO", "DocType", "SignMethod",
                "SignSw", "Agree", "Sign", "pNm", "pHpp", "pFm", "pSw", "QutFolder", "File", "pMt", "REGTIME");
        Object[] values = {hospitalCode, date, chartNo, "2", "S", "0", "1", signature,
                "", "", "", "0", "", "", marketingCode, time};
        var parameters = new LinkedHashMap<String, Object>();
        for (int i = 0; i < names.size(); i++) parameters.put(names.get(i), values[i]);
        // ExecuteNonQuery can return -1 with SET NOCOUNT ON; don't interpret it as failure.
        jdbc.execute((ConnectionCallback<Void>) connection -> {
            try (var statement = connection.prepareStatement(sql("sp_Save_PTNTSIGN", names))) {
                bind(statement, names, parameters);
                boolean result = statement.execute();
                while (result || statement.getUpdateCount() != -1) {
                    if (result) try (var rows = statement.getResultSet()) { while (rows.next()) { /* drain */ } }
                    result = statement.getMoreResults();
                }
                return null;
            }
        });
    }

    public boolean patientExists(String hospitalCode, String chartNo) {
        Integer count = jdbc.queryForObject(
                "SELECT COUNT(*) FROM PMCPTNT WHERE HOSPCODE = ? AND PTNTIDNO = ?",
                Integer.class, hospitalCode, chartNo);
        return count != null && count == 1;
    }

    private String scalar(String procedure, List<String> names, Map<String, Object> parameters) {
        return jdbc.execute((ConnectionCallback<String>) connection -> {
            try (var statement = connection.prepareStatement(sql(procedure, names))) {
                bind(statement, names, parameters);
                boolean result = statement.execute();
                String scalar = null;
                boolean found = false;
                while (result || statement.getUpdateCount() != -1) {
                    if (result) {
                        try (var rows = statement.getResultSet()) {
                            while (rows.next()) {
                                if (!found) { scalar = rows.getString(1); found = true; }
                            }
                        }
                    }
                    // Drain all results so late procedure errors are not swallowed.
                    result = statement.getMoreResults();
                }
                return scalar;
            }
        });
    }

    private static String sql(String procedure, List<String> names) {
        return "EXEC dbo." + procedure + " " + names.stream()
                .map(name -> "@" + name + " = ?").collect(Collectors.joining(", "));
    }

    private static void bind(PreparedStatement statement, List<String> names,
                             Map<String, Object> parameters) throws SQLException {
        for (int i = 0; i < names.size(); i++) {
            Object value = parameters.get(names.get(i));
            if (value == null && "PTNTPHOTO".equals(names.get(i))) statement.setNull(i + 1, java.sql.Types.VARBINARY);
            else if (value instanceof byte[] bytes) statement.setBytes(i + 1, bytes);
            else statement.setObject(i + 1, value);
        }
    }
}
