package com.mdkiosk.backend.repository;

import com.mdkiosk.backend.entity.PatientEntity;
import com.mdkiosk.backend.entity.PatientId;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface PatientRepository extends JpaRepository<PatientEntity, PatientId> {

    @Query(value = "SELECT p.* FROM PMCPTNT p WHERE p.PTNTIDNO = :chartNo", nativeQuery = true)
    List<PatientEntity> findByChartNo(@Param("chartNo") String chartNo);

    @Query(value = """
            SELECT p.* FROM PMCPTNT p
            WHERE p.PTNTRRNF + CONVERT(varchar, DecryptByPassPhrase('@Imedic', p.PTNTRRNS)) = :jumin
            """, nativeQuery = true)
    List<PatientEntity> searchByJuminNo(@Param("jumin") String jumin);

    @Query(value = """
            SELECT p.* FROM PMCPTNT p
            WHERE REPLACE(p.PTNTMOBL, '-', '') = :phone
            """, nativeQuery = true)
    List<PatientEntity> searchByHpNo(@Param("phone") String phone);


}
