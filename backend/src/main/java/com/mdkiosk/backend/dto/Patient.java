package com.mdkiosk.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Patient {
    private String chartNo;
    private String name;
    private String juminNo;
    private String hpNo;
    private String birthDate;
    private String address;
    
    @JsonProperty("isNew")
    private boolean isNew;
    
    private String recentDept;
}
