package com.mdkiosk.backend.dto;

import java.util.Set;
import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

@JsonIgnoreProperties(ignoreUnknown = true)
public record KioskSettings(String hospitalName, String themeColor, String patientType,
                            String receiptUserId, String paymentUserId, boolean skipAddress, String printerName,
                            String printOutputMode) {
    public KioskSettings {
        // Existing saved files do not contain this field.
        if (receiptUserId == null) receiptUserId = "";
        if (paymentUserId == null) paymentUserId = "";
        if (printerName == null) printerName = "";
        if (printOutputMode == null) printOutputMode = "PAPER";
    }

    public static KioskSettings defaults() {
        return new KioskSettings("엠디병원 모바일 키오스크", "orange", "ALL", "", "", false, "", "PAPER");
    }

    @JsonIgnore
    public boolean isValid() {
        return hospitalName != null && hospitalName.length() <= 200
                && themeColor != null && Set.of("orange", "green", "blue", "purple").contains(themeColor)
                && patientType != null && Set.of("ALL", "EXISTING_ONLY").contains(patientType)
                && receiptUserId.length() <= 20 && paymentUserId.length() <= 30 && printerName.length() <= 255
                && Set.of("PDF", "PAPER", "PDF_AND_PAPER").contains(printOutputMode);
    }
}
