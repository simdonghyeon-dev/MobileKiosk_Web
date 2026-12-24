package com.mdkiosk.backend.service;

import com.mdkiosk.backend.dto.ReceiptDetails.*;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class ReceiptDetailsCalculatorTest {
    private final ReceiptDetailsCalculator calculator = new ReceiptDetailsCalculator();

    private Row item(String... changes) {
        var values = new HashMap<String, Object>(Map.ofEntries(
                Map.entry("보험유형", "보험"), Map.entry("보조유형", ""), Map.entry("지원구분", ""),
                Map.entry("초재진", "F"), Map.entry("보험분류", "01"), Map.entry("유형번호", ""),
                Map.entry("항목", "진찰료"), Map.entry("청구코드", "AA001"), Map.entry("명칭", "진찰"),
                Map.entry("투여량", "1"), Map.entry("단가", "10000"), Map.entry("투여횟수", "1"),
                Map.entry("투여일수", "1"), Map.entry("확장분류", "01"), Map.entry("수익구분", ""),
                Map.entry("원외구분", "0"), Map.entry("금액", "10000"), Map.entry("비급여", "0"),
                Map.entry("전액본인부담금", "0"), Map.entry("급여본인부담금", "3000"),
                Map.entry("급여공단부담금", "7000"), Map.entry("항목구분", ""), Map.entry("급여구분", "C"),
                Map.entry("진료일자", "2026-10-19")));
        for (int i = 0; i < changes.length; i += 2) values.put(changes[i], changes[i + 1]);
        return new Row(values);
    }

    private Row total(String... changes) {
        var values = new HashMap<String, Object>(Map.of("급여총액", "10000", "본인부담액", "3000", "청구액", "7000", "비급여", "0"));
        for (int i = 0; i < changes.length; i += 2) values.put(changes[i], changes[i + 1]);
        return new Row(values);
    }

    private Report calculate(LocalDate date, LocalDate birthday, List<Row> items, Row total) {
        return calculator.calculate("10001", "Test patient", birthday, new Visit(date, "1"), new Source(items, List.of(total)), false);
    }

    private Report calculate(Row row) {
        return calculate(LocalDate.of(2026, 10, 19), LocalDate.of(1990, 1, 1), List.of(row), total());
    }

    private void amount(String expected, BigDecimal actual) { assertEquals(0, new BigDecimal(expected).compareTo(actual)); }

    @Test void ordinaryInsuranceKeepsExactAmountsAndZeroAdjustments() {
        var report = calculate(item());
        amount("10000", report.items().get(0).amount());
        amount("10000", report.totals().total());
        amount("3000", report.totals().patient());
        amount("7000", report.totals().insurer());
        amount("0", report.adjustments().total());
    }

    @Test void procedureBoundaryChangesSpecialClassificationQuantityAndPrice() {
        Row row = item("확장분류", "05", "투여량", "2", "단가", "100");
        var old = calculate(LocalDate.of(2025, 12, 31), LocalDate.of(1990, 1, 1), List.of(row), total());
        var modern = calculate(LocalDate.of(2026, 1, 1), LocalDate.of(1990, 1, 1), List.of(row), total());
        amount("220", old.items().get(0).amount());
        amount("200", modern.items().get(0).amount());
        amount("2.2", old.items().get(0).quantity());
        amount("2", modern.items().get(0).quantity());
    }

    @Test void medicineExcludesTimesAndExternalNineDigitPrescriptionsAreZero() {
        var ordinary = calculate(item("항목", "내복약", "투여량", "2", "투여횟수", "3", "투여일수", "5", "단가", "10"));
        amount("100", ordinary.items().get(0).amount());
        var external = calculate(item("항목", "내복약", "청구코드", "123456789", "원외구분", "1"));
        amount("0", external.items().get(0).amount());
    }

    @Test void injectionFeeCapsOutpatientQuantityForKk010020054() {
        for (String code : List.of("KK010", "KK020", "KK054")) {
            String classification = switch (code) { case "KK010" -> "16"; case "KK020" -> "17"; default -> "21"; };
            Row fee = item("항목", "주사제", "청구코드", code, "수익구분", "05", "투여량", "9", "단가", "100");
            Row drug = item("항목", "주사제", "보험분류", classification, "유형번호", "0", "청구코드", "DRUG", "투여량", "4");
            var report = calculate(LocalDate.of(2026, 10, 19), LocalDate.of(1990, 1, 1), List.of(fee, drug), total());
            var result = report.items().stream().filter(value -> value.code().equals(code)).findFirst().orElseThrow();
            amount("1", result.quantity());
            amount("100", result.amount());
        }
    }

    @Test void injectionFeeSumsMatchingSameDayDrugQuantitiesForKk051052053() {
        for (String code : List.of("KK051", "KK052", "KK053")) {
            String classification = switch (code) { case "KK051" -> "18"; case "KK052" -> "19"; default -> "20"; };
            Row fee = item("항목", "주사제", "청구코드", code, "수익구분", "05", "투여량", "9", "단가", "100");
            Row drug = item("항목", "주사제", "보험분류", classification, "유형번호", "0", "청구코드", "D", "투여량", "2");
            Row differentDay = item("항목", "주사제", "보험분류", classification, "유형번호", "0", "청구코드", "D2", "투여량", "8", "진료일자", "2026-10-18");
            var report = calculate(LocalDate.of(2026, 10, 19), LocalDate.of(1990, 1, 1), List.of(fee, drug, drug, differentDay), total());
            amount("4", report.items().stream().filter(value -> value.code().equals(code)).findFirst().orElseThrow().quantity());
        }
    }

    @Test void injectionRefundRetainsLastPositiveQuantityLikeLegacyCalculation() {
        Row fee = item("항목", "주사제", "청구코드", "KK051", "수익구분", "05", "투여량", "9", "단가", "100");
        Row drug = item("항목", "주사제", "보험분류", "18", "유형번호", "0", "청구코드", "D", "투여량", "2");
        Row refund = item("항목", "주사제", "보험분류", "18", "유형번호", "0", "청구코드", "D", "투여량", "-3");
        var report = calculate(LocalDate.of(2026, 10, 19), LocalDate.of(1990, 1, 1), List.of(fee, drug, refund), total());
        amount("2", report.items().stream().filter(value -> value.code().equals("KK051")).findFirst().orElseThrow().quantity());
    }

    @Test void seniorFixedThresholdIncludes15000ButNot15001() {
        var birthday = LocalDate.of(1961, 10, 19);
        var date = LocalDate.of(2026, 10, 19);
        var fixed = calculate(date, birthday, List.of(item()), total("급여총액", "15000"));
        var proportional = calculate(date, birthday, List.of(item()), total("급여총액", "15001"));
        amount("0", fixed.items().get(0).patient());
        amount("3000", proportional.items().get(0).patient());
        assertTrue(fixed.remarks().contains("65세 이상 정액"));
        assertTrue(proportional.remarks().contains("65세 이상 정률"));
        var under65 = calculate(date.minusDays(1), birthday, List.of(item()), total());
        assertFalse(under65.remarks().contains("65세"));
    }

    @Test void selectiveCodesAreRelabeledAndFullSelfPayClearsBenefit() {
        var labels = Map.of("A", "100/50", "B", "100/80", "D", "100/30", "E", "100/90", "U", "100/100");
        for (var entry : labels.entrySet()) {
            var report = calculate(item("항목구분", entry.getKey()));
            assertEquals(entry.getValue(), report.items().get(0).category());
            if (entry.getKey().equals("U")) {
                amount("0", report.items().get(0).patient());
                amount("0", report.items().get(0).insurer());
            }
        }
    }

    @Test void uncoveredAmountClearsFullSelfPayAndAidUsesOnlySelectiveRows() {
        var report = calculate(item("비급여", "1000", "전액본인부담금", "1000"));
        amount("0", report.items().get(0).full());
        var aid = calculate(item("보험유형", "급여1종"));
        amount("0", aid.items().get(0).patient());
        assertTrue(aid.remarks().contains("정액"));
        var selectiveAid = calculate(item("보험유형", "급여1종", "항목구분", "A"));
        amount("3000", selectiveAid.items().get(0).patient());
    }

    @Test void generalInsuranceFreeFilteringIsExplicitAndCanBeDisabled() {
        Row excluded = item("보험유형", "일반", "초재진", "D", "보험분류", "02", "유형번호", "0");
        assertThrows(IllegalStateException.class, () -> calculate(excluded));
        var report = calculator.calculate("10001", "Test", LocalDate.of(1990, 1, 1),
                new Visit(LocalDate.of(2026, 10, 19), "1"), new Source(List.of(excluded), List.of(total())), true);
        assertEquals(1, report.items().size());
    }

    @Test void historicalFullSelfPayOverridesPriceAndAmount() {
        Row row = item("전액본인부담금", "1234", "항목", "내복약", "청구코드", "123456789");
        var old = calculate(LocalDate.of(2025, 12, 31), LocalDate.of(1990, 1, 1), List.of(row), total());
        amount("1234", old.items().get(0).amount());
        amount("1234", old.items().get(0).price());
        var modern = calculate(row);
        amount("10000", modern.items().get(0).amount());
        amount("1230", modern.totals().full());
        amount("-4", modern.adjustments().full());
    }

    @Test void veteranChangeUsesLegacyDiscountOnlyBefore20240717() {
        Row row = item("보조유형", "6");
        var old = calculate(LocalDate.of(2024, 7, 16), LocalDate.of(1990, 1, 1), List.of(row), total());
        var modern = calculate(LocalDate.of(2024, 7, 17), LocalDate.of(1990, 1, 1), List.of(row), total());
        // Final totals retain the original routine's auxiliary-type reconciliation.
        amount("3000", old.items().get(0).patient());
        amount("0", modern.items().get(0).patient());
        assertEquals("보훈감면(90%)", modern.remarks());
    }

    @Test void rejectsMissingOrInvalidRequiredDataInsteadOfUsingZero() {
        assertThrows(IllegalStateException.class, () -> calculate(item("단가", "")));
        assertThrows(IllegalStateException.class, () -> calculate(item("투여횟수", "1.5")));
        assertThrows(IllegalStateException.class, () -> calculate(new Row(Map.of())));
        assertThrows(IllegalStateException.class, () -> calculator.calculate("10001", "Test", LocalDate.of(1990, 1, 1),
                new Visit(LocalDate.of(2026, 10, 19), "1"), new Source(List.of(), List.of(total())), false));
    }
}
