package com.mdkiosk.backend.dto;

import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class NewPatientReceiptRequest {
    private String token;
    private String name;
    private String juminNo;
    private String hpNo;
    private String address;
    private String addressDetail;
    private String postalCode;
    private boolean privacyAgree;
    private boolean marketingAgree;
    private String signatureBase64;
}
