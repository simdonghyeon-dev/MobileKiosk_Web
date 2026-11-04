package com.mdkiosk.backend.entity;

import java.io.Serializable;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class PatientId implements Serializable {
    private static final long serialVersionUID = 1L;
    private String hospitalCode;
    private String chartNo;
}
