package com.mdkiosk.backend.dto;

import lombok.Data;

@Data
public class ReceiptRequest {
    private String token = "";
    private String chartNo = "";
    private String name = "";
    private String hpNo = "";
    private String juminNo = "";
    private String deptCode = "";
    private String deptName = "";
    private String doctorName = "";
    private String symptom = "";
    private String signatureBase64 = "";
    private boolean marketingAgree = false;
}
