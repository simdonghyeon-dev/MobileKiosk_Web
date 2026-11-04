package com.mdkiosk.backend.repository;

import com.mdkiosk.backend.entity.PatientEntity;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@DataJpaTest
class PatientRepositoryTest {

    @Autowired
    private PatientRepository patientRepository;

    @Test
    void phoneSearchPreservesMultipleRowsAndCompositeKeys() {
        for (String hospital : List.of("01", "02")) {
            patientRepository.saveAndFlush(PatientEntity.builder()
                    .hospitalCode(hospital).chartNo("10001").name("Test")
                    .juminNo("900101").encryptedJuminBack("")
                    .hpNo("010-1234-5678").birthDate("19900101")
                    .address("Main").addressDetail("Detail").build());
        }
        var results = patientRepository.searchByHpNo("01012345678");
        assertThat(results).hasSize(2);
        assertThat(patientRepository.searchByHpNo("5678")).isEmpty();
        assertThat(patientRepository.searchByHpNo("01000000000")).isEmpty();
        assertThat(patientRepository.searchByHpNo("' OR 1=1 --")).isEmpty();
        assertThat(results).extracting(PatientEntity::getHospitalCode).containsExactlyInAnyOrder("01", "02");
        assertThat(results.get(0).toDto().getAddress()).isEqualTo("Main Detail");
        assertThat(patientRepository.findByChartNo("10001")).hasSize(2);
    }
}
