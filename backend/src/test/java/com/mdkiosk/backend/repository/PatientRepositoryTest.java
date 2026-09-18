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
    @DisplayName("주민번호 앞자리로 환자 검색 테스트")
    void testSearchByJuminNoPrefix() {
        PatientEntity patient = PatientEntity.builder()
                .chartNo("10001")
                .name("강두팔")
                .juminNo("870429-1234567")
                .hpNo("010-1234-1111")
                .birthDate("1987-04-29")
                .address("수원시")
                .isNew(false)
                .recentDept("내과")
                .build();
        patientRepository.save(patient);

        List<PatientEntity> result = patientRepository.searchByJuminNoPrefix("870429");
        assertThat(result).hasSize(1);
        assertThat(result.get(0).getName()).isEqualTo("강두팔");
    }
}
