package com.mdkiosk.backend.service;

import com.mdkiosk.backend.dto.KioskSettings;
import com.mdkiosk.backend.dto.ReceiptDetails.*;
import com.mdkiosk.backend.entity.PatientEntity;
import com.mdkiosk.backend.repository.PatientRepository;
import com.mdkiosk.backend.repository.ReceiptDetailsRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.awt.print.Book;
import java.awt.print.PageFormat;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ReceiptDetailsServiceTest {
    private final ReceiptDetailsRepository repository = mock(ReceiptDetailsRepository.class);
    private final PatientRepository patients = mock(PatientRepository.class);
    private final ReceiptDetailsCalculator calculator = mock(ReceiptDetailsCalculator.class);
    private final KioskSettingsService settings = mock(KioskSettingsService.class);
    private final ReceiptDetailsService service = service("Representative", "");
    private final Visit first = new Visit(LocalDate.of(2026, 10, 19), "1");
    private final Visit second = new Visit(LocalDate.of(2026, 10, 19), "2");
    private final Source source = new Source(List.of(), List.of());
    private final PatientEntity patient = PatientEntity.builder().hospitalCode("A1").chartNo("10001")
            .name("Patient").birthDate("19900101").build();
    private final Amounts zero = new Amounts(BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO);

    private ReceiptDetailsService service(String representative, String stamp) {
        return new ReceiptDetailsService(repository, patients, calculator, settings, representative, stamp, "Dialog", false);
    }

    private Report report(Visit visit) {
        return new Report("10001", "Patient", visit, "보험", "", List.of(
                new Item("진찰료", "2026-10-19", "CODE", "Name", "C", BigDecimal.TEN, BigDecimal.ONE,
                        1, 1, BigDecimal.TEN, BigDecimal.ZERO, BigDecimal.TEN, BigDecimal.ZERO, BigDecimal.ZERO)),
                zero, zero, zero);
    }

    @BeforeEach void setUp() {
        when(settings.get()).thenReturn(KioskSettings.defaults());
        when(patients.findByChartNo("10001")).thenReturn(List.of(patient));
        when(repository.findVisits("10001")).thenReturn(List.of(first, second, new Visit(LocalDate.of(2025, 1, 1), "3")));
        when(repository.load(eq("10001"), any())).thenReturn(source);
        when(calculator.calculate(eq("10001"), eq("Patient"), eq(LocalDate.of(1990, 1, 1)), any(), eq(source), eq(false)))
                .thenAnswer(invocation -> report(invocation.getArgument(3)));
    }

    @Test void loadsEverySerialForSelectedDateWithoutUsingUnselectedDates() {
        var book = new Book();
        service.append(book, new PageFormat(), "10001", List.of("2026-10-19"));
        assertEquals(2, book.getNumberOfPages());
        verify(repository).load("10001", first);
        verify(repository).load("10001", second);
        verify(repository, never()).load(eq("10001"), argThat(visit -> visit.date().getYear() == 2025));
    }

    @Test void allReportsMustLoadBeforeAnyPagesAreAdded() {
        when(repository.load("10001", second)).thenThrow(new IllegalStateException("Missing total"));
        var book = new Book();
        assertThrows(IllegalStateException.class, () -> service.append(book, new PageFormat(), "10001", List.of("2026-10-19")));
        assertEquals(0, book.getNumberOfPages());
    }

    @Test void missingIssuerBirthDateOrSerialFailsBeforeRendering() {
        assertThrows(IllegalStateException.class, () -> service("", "").append(new Book(), new PageFormat(), "10001", List.of("2026-10-19")));
        assertThrows(IllegalStateException.class, () -> service.append(new Book(), new PageFormat(), "10001", List.of("2026-10-20")));
        patient.setBirthDate("");
        assertThrows(IllegalStateException.class, () -> service.append(new Book(), new PageFormat(), "10001", List.of("2026-10-19")));
    }

    @Test void invalidConfiguredStampIsNotSilentlyOmitted() {
        assertThrows(IllegalStateException.class, () -> service("Representative", "nonexistent-stamp.png")
                .append(new Book(), new PageFormat(), "10001", List.of("2026-10-19")));
    }
}
