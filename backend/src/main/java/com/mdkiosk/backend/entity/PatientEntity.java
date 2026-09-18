package com.mdkiosk.backend.entity;

import com.mdkiosk.backend.dto.Patient;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Entity
@Table(name = "PATIENT")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PatientEntity {

    @Id
    @Column(name = "CHART_NO", length = 50)
    private String chartNo;

    @Column(name = "NAME", nullable = false, length = 100)
    private String name;

    @Column(name = "JUMIN_NO", length = 20)
    private String juminNo;

    @Column(name = "HP_NO", length = 20)
    private String hpNo;

    @Column(name = "BIRTH_DATE", length = 10)
    private String birthDate;

    @Column(name = "ADDRESS", length = 255)
    private String address;

    @Column(name = "IS_NEW")
    private Boolean isNew;

    @Column(name = "RECENT_DEPT", length = 100)
    private String recentDept;

    public Patient toDto() {
        return Patient.builder()
                .chartNo(this.chartNo)
                .name(this.name)
                .juminNo(this.juminNo)
                .hpNo(this.hpNo)
                .birthDate(this.birthDate)
                .address(this.address)
                .isNew(Boolean.TRUE.equals(this.isNew))
                .recentDept(this.recentDept)
                .build();
    }

    public static PatientEntity fromDto(Patient dto) {
        return PatientEntity.builder()
                .chartNo(dto.getChartNo())
                .name(dto.getName())
                .juminNo(dto.getJuminNo())
                .hpNo(dto.getHpNo())
                .birthDate(dto.getBirthDate())
                .address(dto.getAddress())
                .isNew(dto.isNew())
                .recentDept(dto.getRecentDept())
                .build();
    }
}
