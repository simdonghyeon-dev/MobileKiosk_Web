package com.mdkiosk.backend.dto;

import lombok.Data;

@Data
public class ReceiptRequest {
    private String token = "";
    private String chartNo = "";
    private String name = "";
    private String hpNo = "";
    private String juminNo = "";
    private String deptCode = "01";
    private String deptName = "일반내과";
    private String doctorName = "김의사";
    private String symptom = "";
    private String signatureBase64 = "";
    private boolean marketingAgree = false;
}
