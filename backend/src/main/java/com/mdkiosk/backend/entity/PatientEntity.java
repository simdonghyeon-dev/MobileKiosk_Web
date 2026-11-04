package com.mdkiosk.backend.entity;

import com.mdkiosk.backend.dto.Patient;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.IdClass;
import jakarta.persistence.Transient;
import org.hibernate.annotations.Nationalized;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Entity
@Table(name = "PMCPTNT")
@IdClass(PatientId.class)
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PatientEntity {

    @Id
    @Column(name = "HOSPCODE", length = 2, nullable = false)
    private String hospitalCode;

    @Id
    @Column(name = "PTNTIDNO", length = 13, nullable = false)
    private String chartNo;

    @Column(name = "PTNTNAME", nullable = false, length = 50)
    private String name;

    @Column(name = "PTNTRRNF", length = 6, nullable = false)
    // PTNTRRNF contains only the six-digit front portion, not the full number.
    private String juminNo;

    @Nationalized
    @Column(name = "PTNTRRNS", columnDefinition = "nvarchar(max)", nullable = false)
    @lombok.ToString.Exclude
    private String encryptedJuminBack;

    @Column(name = "PTNTMOBL", length = 15, nullable = false)
    private String hpNo;

    @Column(name = "PTNTBITH", length = 8, nullable = false)
    private String birthDate;

    @Column(name = "PTNTADDR1", length = 100, nullable = false)
    private String address;

    @Column(name = "PTNTADDR2", length = 100, nullable = false)
    private String addressDetail;

    @Transient
    private Boolean isNew;

    @Transient
    private String recentDept;

    public Patient toDto() {
        return Patient.builder()
                .chartNo(this.chartNo)
                .name(this.name)
                .juminNo(this.juminNo)
                .hpNo(this.hpNo)
                .birthDate(this.birthDate)
                .address(java.util.stream.Stream.of(this.address, this.addressDetail)
                        .filter(value -> value != null && !value.isBlank())
                        .collect(java.util.stream.Collectors.joining(" ")))
                .isNew(Boolean.TRUE.equals(this.isNew))
                .recentDept(this.recentDept)
                .build();
    }

}
