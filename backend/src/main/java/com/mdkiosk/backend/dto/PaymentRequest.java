package com.mdkiosk.backend.dto;

import lombok.Data;

@Data
public class PaymentRequest {
    private String token = "";
    private String chartNo = "";
    private int amount;
    private String payMethod = "CARD"; // CARD, KAKAO_PAY, TOSS
    private String cardNo = "";
    private String apprNo = "";
}
