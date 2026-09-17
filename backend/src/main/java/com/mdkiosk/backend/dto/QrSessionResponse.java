package com.mdkiosk.backend.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class QrSessionResponse {
    private boolean success;
    private String message;
    private QrSession data;
    private String mobileUrl;
}
