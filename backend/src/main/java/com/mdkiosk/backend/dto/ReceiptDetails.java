package com.mdkiosk.backend.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

public final class ReceiptDetails {
    private ReceiptDetails() {}

    public record Visit(LocalDate date, String serial) {}

    public record Row(Map<String, Object> values) {
        public String text(String column) {
            if (!values.containsKey(column)) {
                throw new IllegalStateException("세부내역서 조회 결과에 필수 컬럼이 없습니다: " + column);
            }
            Object value = values.get(column);
            return value == null ? "" : value.toString().trim();
        }

        public BigDecimal amount(String column) {
            try {
                return new BigDecimal(text(column));
            } catch (NumberFormatException e) {
                throw new IllegalStateException("세부내역서 금액 또는 수량 형식을 확인해주세요: " + column, e);
            }
        }

        public int integer(String column) {
            try {
                return amount(column).intValueExact();
            } catch (ArithmeticException e) {
                throw new IllegalStateException("세부내역서 정수 형식을 확인해주세요: " + column, e);
            }
        }
    }

    public record Source(List<Row> items, List<Row> totals) {}

    public record Item(String category, String date, String code, String name, String benefit,
                       BigDecimal price, BigDecimal quantity, int times, int days,
                       BigDecimal amount, BigDecimal patient, BigDecimal insurer,
                       BigDecimal full, BigDecimal uncovered) {}

    public record Amounts(BigDecimal total, BigDecimal patient, BigDecimal insurer,
                          BigDecimal full, BigDecimal uncovered) {}

    public record Report(String chartNo, String patientName, Visit visit, String insurance,
                         String remarks, List<Item> items, Amounts raw, Amounts adjustments, Amounts totals) {}
}
