package com.mdkiosk.backend.service;

import com.mdkiosk.backend.dto.ReceiptDetails.*;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.Period;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Set;

@Service
public class ReceiptDetailsCalculator {
    private static final BigDecimal ZERO = BigDecimal.ZERO;
    private static final LocalDate NEW_CALCULATION = LocalDate.of(2026, 1, 1);
    private static final LocalDate VETERAN_CHANGE = LocalDate.of(2024, 7, 17);
    private static final Set<String> AID = Set.of("급여1종", "급여1종장애", "급여2종", "급여2종장애");
    private static final Set<String> VETERANS = Set.of("4", "5", "6", "7", "8", "L", "M");
    private static final Set<String> DISCOUNTS = Set.of("6", "7", "8", "L", "M");
    private static final Set<String> SELECTIVE = Set.of("A", "B", "D", "E");

    public Report calculate(String chartNo, String patientName, LocalDate birthDate, Visit visit,
                            Source source, boolean excludeFreeFilter) {
        if (source.items().isEmpty() || source.totals().isEmpty()) {
            throw new IllegalStateException("선택한 진료일과 일련번호의 세부내역서 데이터가 없습니다.");
        }
        if (birthDate.isAfter(visit.date())) throw new IllegalStateException("환자 생년월일과 진료일을 확인해주세요.");
        boolean old = visit.date().isBefore(NEW_CALCULATION);
        boolean senior = Period.between(birthDate, visit.date()).getYears() >= 65;
        var items = new ArrayList<Item>();
        BigDecimal sum = ZERO, patient = ZERO, insurer = ZERO, full = ZERO, uncovered = ZERO;
        BigDecimal selectivePatient = ZERO, selectiveInsurer = ZERO;
        String insurance = "", auxiliary = "", support = "";
        boolean fixed = false;
        BigDecimal totalBenefit = ZERO;
        for (Row total : source.totals()) {
            if (!total.text("급여총액").isBlank()) totalBenefit = total.amount("급여총액");
        }

        for (Row row : source.items()) {
            insurance = row.text("보험유형");
            auxiliary = row.text("보조유형");
            support = row.text("지원구분");
            if ("일반".equals(insurance) && "D".equals(row.text("초재진")) && !excludeFreeFilter
                    && !"01".equals(row.text("보험분류")) && !"1".equals(row.text("유형번호"))) continue;

            String category = row.text("항목"), code = row.text("청구코드");
            BigDecimal quantity = row.amount("투여량"), price = row.amount("단가");
            int times = row.integer("투여횟수"), days = row.integer("투여일수");
            String classification = row.text("확장분류");
            BigDecimal amount;
            boolean medicine = Set.of("내복약", "외용약", "주사제").contains(category);
            if (medicine) {
                if ("주사제".equals(category) && "01".equals(row.text("보험분류"))
                        && row.text("유형번호").isEmpty() && "05".equals(row.text("수익구분"))) {
                    quantity = injectionQuantity(row, source.items(), quantity);
                }
                amount = price.multiply(quantity).multiply(BigDecimal.valueOf(days));
                if (code.length() == 9) {
                    if (row.integer("원외구분") == 1) amount = ZERO;
                    if (!"35".equals(classification) && old && row.amount("전액본인부담금").signum() > 0) {
                        price = row.amount("전액본인부담금");
                        amount = price;
                    }
                }
            } else {
                if (Set.of("02", "03", "04").contains(classification)) {
                    amount = price.multiply(BigDecimal.valueOf(times)).multiply(BigDecimal.valueOf(days));
                } else if ("05".equals(classification)) {
                    if (old) quantity = quantity.multiply(new BigDecimal("1.1"));
                    amount = price.multiply(quantity).multiply(BigDecimal.valueOf(days));
                } else {
                    amount = price.multiply(quantity).multiply(BigDecimal.valueOf(times)).multiply(BigDecimal.valueOf(days));
                }
                if ("일반".equals(insurance)) {
                    amount = row.amount("비급여");
                    if (old && quantity.signum() > 0) price = divide(amount, quantity);
                }
                if (old && row.amount("전액본인부담금").signum() > 0) {
                    price = row.amount("전액본인부담금");
                    amount = price;
                }
            }
            sum = sum.add(amount);

            BigDecimal itemPatient = ZERO, itemInsurer = ZERO;
            BigDecimal itemFull = row.amount("전액본인부담금");
            BigDecimal itemUncovered = row.amount("비급여");
            String group = row.text("항목구분");
            String prefix = group.isEmpty() ? "" : group.substring(0, 1);
            boolean specialAid = AID.contains(insurance)
                    || ("보험".equals(insurance) && Set.of("F", "C", "E").contains(auxiliary));
            if (specialAid) {
                if (Set.of("A", "B", "D", "E", "S").contains(prefix)
                        || ("보험".equals(insurance) && "C".equals(auxiliary))) {
                    itemPatient = row.amount("급여본인부담금");
                    itemInsurer = row.amount("급여공단부담금");
                }
            } else {
                if (isFullInsurance(insurance)) {
                    if (itemFull.signum() == 0) itemFull = row.amount("급여본인부담금").add(row.amount("급여공단부담금"));
                } else {
                    itemPatient = row.amount("급여본인부담금");
                    itemInsurer = row.amount("급여공단부담금");
                }
                if (senior && totalBenefit.compareTo(new BigDecimal("15000")) <= 0) {
                    itemPatient = SELECTIVE.contains(prefix) ? row.amount("급여본인부담금") : ZERO;
                    itemInsurer = SELECTIVE.contains(prefix) ? row.amount("급여공단부담금") : ZERO;
                    fixed = true;
                }
                if ("일반".equals(insurance) || (!visit.date().isBefore(VETERAN_CHANGE)
                        && "보험".equals(insurance) && DISCOUNTS.contains(auxiliary))) {
                    itemPatient = ZERO;
                    itemInsurer = ZERO;
                }
            }
            if (itemUncovered.signum() > 0) itemFull = ZERO;
            if (quantity.signum() > 0) {
                if (SELECTIVE.contains(prefix)) {
                    category = switch (prefix) {
                        case "A" -> "100/50";
                        case "B" -> "100/80";
                        case "D" -> "100/30";
                        default -> "100/90";
                    };
                    selectivePatient = selectivePatient.add(itemPatient);
                    selectiveInsurer = selectiveInsurer.add(itemInsurer);
                } else if ("U".equals(prefix)) {
                    category = "100/100";
                    itemPatient = ZERO;
                    itemInsurer = ZERO;
                } else if (old) {
                    price = divide(amount, quantity);
                }
            }
            items.add(new Item(category, row.text("진료일자"), code, row.text("명칭"), row.text("급여구분"),
                    price, quantity, times, days, amount, itemPatient, itemInsurer, itemFull, itemUncovered));
            if (!isAid(insurance, auxiliary)) {
                if (!auxiliary.isEmpty()) {
                    patient = patient.add(row.amount("급여본인부담금"));
                    insurer = insurer.add(row.amount("급여공단부담금"));
                } else if (fixed) {
                    patient = ZERO;
                    insurer = ZERO;
                } else {
                    patient = patient.add(itemPatient);
                    insurer = insurer.add(itemInsurer);
                }
            }
            full = full.add(itemFull);
            uncovered = uncovered.add(itemUncovered);
        }
        if (items.isEmpty()) throw new IllegalStateException("출력할 세부내역서 항목이 없습니다.");
        BigDecimal total = ZERO, totalPatient = ZERO, totalInsurer = ZERO, totalUncovered = ZERO;
        for (Row row : source.totals()) {
            if (row.text("급여총액").isBlank()) {
                total = ZERO; totalPatient = ZERO; totalInsurer = ZERO; totalUncovered = ZERO;
            } else {
                total = row.amount("급여총액");
                totalPatient = row.amount("본인부담액");
                totalInsurer = row.amount("청구액");
                if (visit.date().isBefore(VETERAN_CHANGE)) {
                    String rate = switch (auxiliary) { case "6" -> "0.1"; case "7" -> "0.4"; case "8" -> "0.5"; default -> ""; };
                    if (!rate.isEmpty()) totalPatient = truncate(truncate(totalPatient.multiply(new BigDecimal(rate)), 1), 100);
                } else if ("보험".equals(insurance) && DISCOUNTS.contains(auxiliary)) {
                    totalPatient = truncate(totalPatient, 100);
                }
                totalUncovered = floor(row.amount("비급여"), 10);
            }
        }
        BigDecimal totalFull = full;
        if (uncovered.signum() == 0) totalUncovered = ZERO;
        if (isFullInsurance(insurance) && totalUncovered.signum() > 0) totalUncovered = uncovered;
        total = total.add(floor(full, 10));
        if (floor(sum, 10).compareTo(total) != 0) total = total.add(totalUncovered);
        if ("보훈무자격자".equals(insurance) || VETERANS.contains(auxiliary)) total = sum;
        if (isAid(insurance, auxiliary)) {
            patient = totalPatient.add(selectivePatient);
            insurer = totalInsurer.add(selectiveInsurer);
        } else if (!auxiliary.isEmpty()) {
            if (support.isEmpty()) {
                if (VETERANS.contains(auxiliary)) {
                    if (!"보훈무자격자".equals(insurance)) insurer = total.subtract(patient);
                } else {
                    patient = totalPatient.add(selectivePatient);
                    insurer = totalInsurer.add(selectiveInsurer);
                }
            }
        } else if (patient.divide(new BigDecimal("100"), 0, RoundingMode.HALF_EVEN)
                .multiply(new BigDecimal("100")).compareTo(totalPatient) < 0) {
            patient = sum.subtract(totalInsurer).subtract(totalUncovered);
            insurer = sum.subtract(patient).subtract(totalUncovered);
        }
        totalPatient = totalPatient.add(selectivePatient);
        totalInsurer = totalInsurer.add(selectiveInsurer);
        if (total.compareTo(sum) > 0) total = truncate(sum, 10);
        if (fixed) { patient = totalPatient; insurer = totalInsurer; }
        if (isFullInsurance(insurance)) { patient = ZERO; insurer = ZERO; }
        if ("일반".equals(insurance)) { total = floor(uncovered, 100); totalUncovered = total; }
        switch (auxiliary) {
            case "4" -> { totalPatient = ZERO; totalInsurer = insurer; }
            case "5" -> totalInsurer = insurer;
            case "6", "7", "8", "L", "M" -> { totalPatient = patient; totalInsurer = insurer; }
            default -> {
                total = totalPatient.add(totalInsurer).add(totalFull).add(totalUncovered);
                sum = patient.add(insurer).add(totalFull).add(uncovered);
            }
        }
        if ("자보".equals(insurance)) { total = sum; totalInsurer = insurer; }
        BigDecimal roundedFull = floor(full, 10);
        if (roundedFull.compareTo(totalUncovered.subtract(uncovered)) == 0) totalUncovered = uncovered;
        var raw = new Amounts(sum, patient, insurer, totalFull, uncovered);
        var totals = new Amounts(total, totalPatient, totalInsurer, roundedFull, totalUncovered);
        // The legacy report rounds full-self-pay independently; total itself is retained from its calculation.
        var adjustments = new Amounts(total.subtract(sum), totalPatient.subtract(patient),
                totalInsurer.subtract(insurer), roundedFull.subtract(totalFull), totalUncovered.subtract(uncovered));
        items.sort(Comparator.comparing(Item::category).reversed());
        return new Report(chartNo, patientName, visit, insurance, remarks(insurance, auxiliary, support, senior, fixed),
                List.copyOf(items), raw, adjustments, totals);
    }

    private BigDecimal injectionQuantity(Row row, List<Row> rows, BigDecimal original) {
        String classification = switch (row.text("청구코드")) {
            case "KK010" -> "16"; case "KK020" -> "17"; case "KK051" -> "18";
            case "KK052" -> "19"; case "KK053" -> "20"; case "KK054" -> "21"; default -> "";
        };
        if (classification.isEmpty()) return original;
        BigDecimal quantity = ZERO;
        BigDecimal result = original;
        for (Row candidate : rows) {
            if (row.text("진료일자").equals(candidate.text("진료일자"))
                    && classification.equals(candidate.text("보험분류")) && "주사제".equals(candidate.text("항목"))
                    && "0".equals(candidate.text("유형번호")) && !candidate.text("청구코드").startsWith("KK")) {
                quantity = quantity.add(candidate.amount("투여량"));
                if (quantity.signum() > 0 && Set.of("16", "17", "21").contains(classification)) return BigDecimal.ONE;
                if (quantity.signum() > 0) result = quantity;
            }
        }
        return result;
    }

    private boolean isFullInsurance(String insurance) { return Set.of("보험(100/100)", "보호(100/100)").contains(insurance); }
    private boolean isAid(String insurance, String auxiliary) { return AID.contains(insurance) || ("보험".equals(insurance) && "F".equals(auxiliary)); }
    private BigDecimal divide(BigDecimal value, BigDecimal divisor) { return value.divide(divisor, 28, RoundingMode.HALF_EVEN).stripTrailingZeros(); }
    private BigDecimal floor(BigDecimal value, int unit) { return value.divide(BigDecimal.valueOf(unit), 0, RoundingMode.FLOOR).multiply(BigDecimal.valueOf(unit)); }
    private BigDecimal truncate(BigDecimal value, int unit) { return value.divide(BigDecimal.valueOf(unit), 0, RoundingMode.DOWN).multiply(BigDecimal.valueOf(unit)); }

    private String remarks(String insurance, String auxiliary, String support, boolean senior, boolean fixed) {
        String result = switch (auxiliary) {
            case "C" -> "차상위1종"; case "E" -> "차상위2종"; case "F" -> "차상위2종 장애인";
            case "H" -> "희귀난치성지원대상"; case "G" -> "결핵환자등록종"; case "1" -> "공상";
            case "4" -> "보훈국비(100%)"; case "5" -> "보훈 상이7등급"; case "6" -> "보훈감면(90%)";
            case "7" -> "보훈감면(60%)"; case "8" -> "보훈감면(50%)"; case "L" -> "차상위보훈감면(90%)";
            case "M" -> "차상위보훈감면(60%)"; default -> "";
        };
        result += switch (support) {
            case "A" -> " 행려"; case "B" -> " 특례미등록"; case "J" -> " 중증암등록"; case "C" -> " 본인면제";
            case "S" -> " 산정특례"; case "M" -> " 의사본인처방"; case "D" -> " DRG"; default -> "";
        };
        if (isAid(insurance, auxiliary)) result += "정액";
        else if (senior && !"DRG".equals(support) && !isFullInsurance(insurance)) result += fixed ? "65세 이상 정액" : "65세 이상 정률";
        return result.trim();
    }
}
