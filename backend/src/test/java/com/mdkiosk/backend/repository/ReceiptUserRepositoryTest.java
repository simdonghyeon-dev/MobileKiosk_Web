package com.mdkiosk.backend.repository;

import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import javax.sql.DataSource;
import java.sql.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ReceiptUserRepositoryTest {
    @Test void visitDateProcedureBindsHospitalAndChartAndReadsReceiptDate() throws Exception {
        var source = mock(DataSource.class);
        var connection = mock(Connection.class);
        var call = mock(CallableStatement.class);
        var rows = mock(ResultSet.class);
        when(source.getConnection()).thenReturn(connection);
        when(connection.prepareCall("{call dbo.sp_Select_PAOSUNAB_Receipt(?,?)}")).thenReturn(call);
        when(call.executeQuery()).thenReturn(rows);
        when(rows.next()).thenReturn(true, false);
        when(rows.getString("수납일자")).thenReturn("2026-10-19");
        var repository = new KioskReceiptRepository(new JdbcTemplate(source), "", mock(com.mdkiosk.backend.service.KioskSettingsService.class));
        assertEquals(java.util.List.of("2026-10-19"), repository.findVisitDates("10001"));
        verify(call).setString(1, "A1");
        verify(call).setString(2, "10001");
        verify(rows).close();
        verify(call).close();
    }

    @Test void mapsProcedureAliasesAndPreservesOrderAndConnectionIsolation() throws Exception {
        var source = mock(DataSource.class);
        var connection = mock(Connection.class);
        var call = mock(CallableStatement.class);
        var rows = mock(ResultSet.class);
        when(source.getConnection()).thenReturn(connection);
        when(connection.getTransactionIsolation()).thenReturn(Connection.TRANSACTION_READ_COMMITTED);
        when(connection.prepareCall("{call dbo.sp_Select_UserPart(?,?,?)}")).thenReturn(call);
        when(call.executeQuery()).thenReturn(rows);
        when(rows.next()).thenReturn(true, true, false);
        when(rows.getString("코드")).thenReturn("U01", "U02");
        when(rows.getString("명칭")).thenReturn("직원 A", "직원 B");
        var users = new ReceiptUserRepository(new JdbcTemplate(source), "A1").findAll();
        assertEquals(2, users.size());
        assertEquals("U01", users.get(0).id());
        assertEquals("직원 B", users.get(1).name());
        verify(call).setString(1, "A1");
        verify(call).setString(2, "");
        verify(call).setString(3, "");
        verify(rows).close();
        verify(call).close();
        verify(connection).setTransactionIsolation(Connection.TRANSACTION_READ_COMMITTED);
    }
}
