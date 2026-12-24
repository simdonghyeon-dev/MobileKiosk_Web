package com.mdkiosk.backend.repository;

import com.mdkiosk.backend.dto.ReceiptDetails.Row;
import com.mdkiosk.backend.dto.ReceiptDetails.Source;
import com.mdkiosk.backend.dto.ReceiptDetails.Visit;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.ColumnMapRowMapper;
import org.springframework.jdbc.core.ConnectionCallback;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.PreparedStatement;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;

@Repository
@RequiredArgsConstructor
public class ReceiptDetailsRepository {
    private static final LocalDate NEW_CALCULATION = LocalDate.of(2026, 1, 1);
    private final JdbcTemplate jdbc;

    public List<Visit> findVisits(String chartNo) {
        return query("{call dbo.sp_Select_PAOSUNAB_Receipt(?,?)}", List.of("A1", chartNo)).stream()
                .map(row -> {
                    String serial = row.text("일련번호");
                    if (serial.isBlank()) throw new IllegalStateException("세부내역서 일련번호를 확인하지 못했습니다.");
                    return new Visit(parseDate(row.text("수납일자")), serial);
                })
                .filter(visit -> !"98".equals(visit.serial()))
                .distinct()
                .toList();
    }

    public Source load(String chartNo, Visit visit) {
        boolean modern = !visit.date().isBefore(NEW_CALCULATION);
        String details = modern ? "sp_Select_RECEIPT_CALC_New2_Ver2" : "sp_Select_RECEIPT_CALC_New";
        String totals = modern ? "sp_Select_RECEIPT_CALC_TOT_Ver2" : "sp_Select_RECEIPT_CALC_TOT";
        String arguments = " @HOSPCODE=?, @PTNTIDNO=?, @시작일자=?, @종료일자=?, @입원외래=?, @일련번호=?";
        List<Object> parameters = List.of("A1", chartNo, visit.date().toString(), visit.date().toString(), 0, visit.serial());
        var detailParameters = new ArrayList<>(parameters);
        detailParameters.add("0");
        return new Source(query("EXEC dbo." + details + arguments + ", @DRG행위=?", detailParameters),
                query("EXEC dbo." + totals + arguments, parameters));
    }

    private List<Row> query(String sql, List<?> parameters) {
        return jdbc.execute((ConnectionCallback<List<Row>>) connection -> {
            int isolation = connection.getTransactionIsolation();
            try (PreparedStatement statement = connection.prepareStatement(sql)) {
                for (int i = 0; i < parameters.size(); i++) statement.setObject(i + 1, parameters.get(i));
                var result = new ArrayList<Row>();
                var mapper = new ColumnMapRowMapper();
                boolean rows = statement.execute();
                boolean first = true;
                while (rows || statement.getUpdateCount() != -1) {
                    if (rows) {
                        try (var rs = statement.getResultSet()) {
                            int rowIndex = 0;
                            while (rs.next()) {
                                if (first) result.add(new Row(mapper.mapRow(rs, rowIndex++)));
                            }
                            first = false;
                        }
                    }
                    // Some procedures return update counts before data and errors after it.
                    rows = statement.getMoreResults();
                }
                return List.copyOf(result);
            } finally {
                if (connection.getTransactionIsolation() != isolation) connection.setTransactionIsolation(isolation);
            }
        });
    }

    private LocalDate parseDate(String value) {
        try {
            return value.matches("\\d{8}") ? LocalDate.parse(value, DateTimeFormatter.BASIC_ISO_DATE) : LocalDate.parse(value);
        } catch (DateTimeParseException e) {
            throw new IllegalStateException("세부내역서 수납일자 형식을 확인하지 못했습니다.", e);
        }
    }
}
