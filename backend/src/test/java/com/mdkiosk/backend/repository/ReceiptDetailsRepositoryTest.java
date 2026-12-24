package com.mdkiosk.backend.repository;

import com.mdkiosk.backend.dto.ReceiptDetails.Visit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.ResultSetMetaData;
import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ReceiptDetailsRepositoryTest {
    private final DataSource source = mock(DataSource.class);
    private final Connection connection = mock(Connection.class);
    private final ReceiptDetailsRepository repository = new ReceiptDetailsRepository(new JdbcTemplate(source));

    @BeforeEach void setUp() throws Exception {
        when(source.getConnection()).thenReturn(connection);
        when(connection.getTransactionIsolation()).thenReturn(Connection.TRANSACTION_READ_COMMITTED);
    }

    private PreparedStatement emptyStatement() throws Exception {
        var statement = mock(PreparedStatement.class);
        when(statement.getUpdateCount()).thenReturn(-1);
        return statement;
    }

    @Test void selectsProcedureAtExact20260101BoundaryAndBindsActualSerial() throws Exception {
        String arguments = " @HOSPCODE=?, @PTNTIDNO=?, @시작일자=?, @종료일자=?, @입원외래=?, @일련번호=?";
        for (String date : List.of("2025-12-31", "2026-01-01")) {
            boolean modern = date.startsWith("2026");
            String detailSql = "EXEC dbo." + (modern ? "sp_Select_RECEIPT_CALC_New2_Ver2" : "sp_Select_RECEIPT_CALC_New")
                    + arguments + ", @DRG행위=?";
            String totalSql = "EXEC dbo." + (modern ? "sp_Select_RECEIPT_CALC_TOT_Ver2" : "sp_Select_RECEIPT_CALC_TOT") + arguments;
            var detail = emptyStatement();
            var total = emptyStatement();
            when(connection.prepareStatement(detailSql)).thenReturn(detail);
            when(connection.prepareStatement(totalSql)).thenReturn(total);
            repository.load("10001", new Visit(LocalDate.parse(date), "99"));
            for (var statement : List.of(detail, total)) {
                verify(statement).setObject(1, "A1");
                verify(statement).setObject(2, "10001");
                verify(statement).setObject(3, date);
                verify(statement).setObject(4, date);
                verify(statement).setObject(5, 0);
                verify(statement).setObject(6, "99");
                verify(statement).close();
            }
            verify(detail).setObject(7, "0");
            verify(total, never()).setObject(eq(7), any());
        }
    }

    @Test void normalizesDatesDeduplicatesSerialsExcludes98AndRetains99() throws Exception {
        var statement = emptyStatement();
        var rows = mock(ResultSet.class);
        var meta = mock(ResultSetMetaData.class);
        when(connection.prepareStatement("{call dbo.sp_Select_PAOSUNAB_Receipt(?,?)}")).thenReturn(statement);
        when(statement.execute()).thenReturn(true);
        when(statement.getResultSet()).thenReturn(rows);
        when(rows.getMetaData()).thenReturn(meta);
        when(meta.getColumnCount()).thenReturn(2);
        when(meta.getColumnLabel(1)).thenReturn("수납일자");
        when(meta.getColumnLabel(2)).thenReturn("일련번호");
        when(rows.next()).thenReturn(true, true, true, true, false);
        when(rows.getObject(1)).thenReturn("20261019", "2026-10-19", "2026-10-19", "2026-10-19");
        when(rows.getObject(2)).thenReturn("1", "1", "98", "99");
        assertEquals(List.of(new Visit(LocalDate.of(2026, 10, 19), "1"),
                new Visit(LocalDate.of(2026, 10, 19), "99")), repository.findVisits("10001"));
        verify(statement).setObject(1, "A1");
        verify(statement).setObject(2, "10001");
        verify(rows).close();
    }

    @Test void drainsLateErrorsAndRestoresIsolation() throws Exception {
        var statement = emptyStatement();
        when(connection.prepareStatement("{call dbo.sp_Select_PAOSUNAB_Receipt(?,?)}")).thenReturn(statement);
        when(statement.execute()).thenReturn(false);
        when(statement.getUpdateCount()).thenReturn(1);
        when(statement.getMoreResults()).thenThrow(new java.sql.SQLException("Late procedure failure"));
        when(connection.getTransactionIsolation()).thenReturn(Connection.TRANSACTION_READ_COMMITTED, Connection.TRANSACTION_READ_UNCOMMITTED);
        assertThrows(org.springframework.dao.DataAccessException.class, () -> repository.findVisits("10001"));
        verify(connection).setTransactionIsolation(Connection.TRANSACTION_READ_COMMITTED);
        verify(statement).close();
    }
}
