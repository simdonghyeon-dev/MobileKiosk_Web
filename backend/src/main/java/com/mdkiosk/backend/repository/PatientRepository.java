package com.mdkiosk.backend.repository;

import com.mdkiosk.backend.entity.PatientEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface PatientRepository extends JpaRepository<PatientEntity, String> {

    @Query("SELECT p FROM PatientEntity p WHERE REPLACE(p.juminNo, '-', '') LIKE CONCAT(:juminNoPrefix, '%')")
    List<PatientEntity> searchByJuminNoPrefix(@Param("juminNoPrefix") String juminNoPrefix);

    @Query("SELECT p FROM PatientEntity p WHERE REPLACE(p.hpNo, '-', '') LIKE CONCAT('%', :hpNoSuffix) OR REPLACE(p.hpNo, '-', '') = :hpNoVal")
    List<PatientEntity> searchByHpNo(@Param("hpNoSuffix") String hpNoSuffix, @Param("hpNoVal") String hpNoVal);
}
