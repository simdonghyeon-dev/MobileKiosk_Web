package com.mdkiosk.backend.service;

import com.mdkiosk.backend.dto.KioskSettings;
import com.mdkiosk.backend.dto.ReceiptDto.DocumentType;
import com.mdkiosk.backend.dto.ReceiptDto.PrintRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import javax.print.PrintService;
import javax.print.PrintServiceLookup;
import java.awt.print.Book;
import java.awt.print.PageFormat;
import java.awt.print.Printable;
import java.awt.print.PrinterException;
import java.awt.print.PrinterJob;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class DocumentPrintServiceTest {
    private final KioskSettingsService settings = mock(KioskSettingsService.class);
    private final KioskBizService biz = mock(KioskBizService.class);
    private final ReceiptDetailsService details = mock(ReceiptDetailsService.class);
    private final DocumentPrintService service = spy(new DocumentPrintService(settings, biz, details));
    private final PrinterJob job = mock(PrinterJob.class);
    private final PrintService printer = mock(PrintService.class);
    private final PrintService otherPrinter = mock(PrintService.class);
    private final List<String> dates = List.of("2026-10-19");

    @BeforeEach void setUp() {
        when(settings.get()).thenReturn(new KioskSettings("Hospital", "orange", "ALL", "", "", false, "Selected printer", "PAPER"));
        when(biz.getVisitDates("10001")).thenReturn(dates);
        when(printer.getName()).thenReturn("Selected printer");
        when(otherPrinter.getName()).thenReturn("Other printer");
        when(job.defaultPage()).thenReturn(new PageFormat());
        when(job.validatePage(any())).thenAnswer(invocation -> invocation.getArgument(0));
    }

    private PrintRequest request(DocumentType type) {
        return new PrintRequest("token", "10001", dates, type);
    }

    private void addReceiptTemplate() {
        doAnswer(invocation -> {
            Book book = invocation.getArgument(0);
            book.append((graphics, format, index) -> Printable.PAGE_EXISTS, invocation.getArgument(1));
            return null;
        }).when(service).printReceipt(any(), any(), anyString(), anyList());
    }

    @Test void rejectsInvalidInputAndUnownedVisitDates() {
        for (var request : List.of(
                new PrintRequest("token", "", dates, DocumentType.RECEIPT),
                new PrintRequest("token", "10001", null, DocumentType.RECEIPT),
                new PrintRequest("token", "10001", List.of(), DocumentType.RECEIPT),
                new PrintRequest("token", "10001", java.util.Arrays.asList((String) null), DocumentType.RECEIPT),
                new PrintRequest("token", "10001", List.of("20261019"), DocumentType.RECEIPT),
                new PrintRequest("token", "10001", dates, null))) {
            assertThrows(IllegalArgumentException.class, () -> service.print(request));
        }
        assertThrows(IllegalArgumentException.class, () -> service.print(
                new PrintRequest("token", "10001", List.of("2026-02-30"), DocumentType.RECEIPT)));
        verifyNoInteractions(settings, job);
    }

    @Test void rejectsMissingPrinterSetting() {
        when(settings.get()).thenReturn(KioskSettings.defaults());
        assertThrows(IllegalStateException.class, () -> service.print(request(DocumentType.RECEIPT)));
        verifyNoInteractions(job);
    }

    @Test void doesNotFallBackToAnotherPrinter() {
        try (var lookup = mockStatic(PrintServiceLookup.class); var jobs = mockStatic(PrinterJob.class)) {
            lookup.when(() -> PrintServiceLookup.lookupPrintServices(null, null))
                    .thenReturn(new PrintService[]{otherPrinter});
            assertThrows(IllegalStateException.class, () -> service.print(request(DocumentType.RECEIPT)));
            jobs.verifyNoInteractions();
        }
    }

    @Test void emptyReceiptTemplateNeverSubmitsBlankJob() throws Exception {
        try (var lookup = mockStatic(PrintServiceLookup.class); var jobs = mockStatic(PrinterJob.class)) {
            lookup.when(() -> PrintServiceLookup.lookupPrintServices(null, null)).thenReturn(new PrintService[]{printer});
            jobs.when(PrinterJob::getPrinterJob).thenReturn(job);
            assertThrows(IllegalStateException.class, () -> service.print(request(DocumentType.RECEIPT)));
            verify(job, never()).print();
        }
    }

    @Test void missingDetailsTemplateDoesNotPrintOnlyTheReceipt() throws Exception {
        addReceiptTemplate();
        try (var lookup = mockStatic(PrintServiceLookup.class); var jobs = mockStatic(PrinterJob.class)) {
            lookup.when(() -> PrintServiceLookup.lookupPrintServices(null, null)).thenReturn(new PrintService[]{printer});
            jobs.when(PrinterJob::getPrinterJob).thenReturn(job);
            assertThrows(IllegalStateException.class, () -> service.print(request(DocumentType.RECEIPT_AND_DETAILS)));
            verify(job, never()).print();
        }
    }

    @Test void submitsReceiptOnceToSavedPrinterAndDeduplicatesDates() throws Exception {
        addReceiptTemplate();
        try (var lookup = mockStatic(PrintServiceLookup.class); var jobs = mockStatic(PrinterJob.class)) {
            lookup.when(() -> PrintServiceLookup.lookupPrintServices(null, null))
                    .thenReturn(new PrintService[]{otherPrinter, printer});
            jobs.when(PrinterJob::getPrinterJob).thenReturn(job);
            service.print(new PrintRequest("token", "10001", List.of(dates.get(0), dates.get(0)), DocumentType.RECEIPT));
            verify(service).printReceipt(any(), any(), eq("10001"), eq(dates));
            verify(service, never()).printDetails(any(), any(), anyString(), anyList());
            verify(job).setPrintService(printer);
            verify(job).setCopies(1);
            verify(job).setPageable(argThat(book -> book.getNumberOfPages() == 1));
            verify(job).print();
        }
    }

    @Test void submitsBothTemplatesInOneJobAndPropagatesPrinterFailure() throws Exception {
        addReceiptTemplate();
        doAnswer(invocation -> {
            Book book = invocation.getArgument(0);
            book.append((graphics, format, index) -> Printable.PAGE_EXISTS, invocation.getArgument(1));
            return null;
        }).when(service).printDetails(any(), any(), anyString(), anyList());
        try (var lookup = mockStatic(PrintServiceLookup.class); var jobs = mockStatic(PrinterJob.class)) {
            lookup.when(() -> PrintServiceLookup.lookupPrintServices(null, null)).thenReturn(new PrintService[]{printer});
            jobs.when(PrinterJob::getPrinterJob).thenReturn(job);
            service.print(request(DocumentType.RECEIPT_AND_DETAILS));
            verify(job).setPageable(argThat(book -> book.getNumberOfPages() == 2));
            verify(job).print();
            doThrow(new PrinterException("Offline")).when(job).print();
            assertThrows(PrinterException.class, () -> service.print(request(DocumentType.RECEIPT_AND_DETAILS)));
        }
    }

    @Test void detailsOnlyBypassesEmptyReceiptAndUsesLandscapeA4() throws Exception {
        doAnswer(invocation -> {
            Book book = invocation.getArgument(0);
            PageFormat format = invocation.getArgument(1);
            assertEquals(PageFormat.LANDSCAPE, format.getOrientation());
            assertEquals(297 / 25.4 * 72, format.getWidth(), 0.1);
            book.append((graphics, pageFormat, index) -> Printable.PAGE_EXISTS, format);
            return null;
        }).when(details).append(any(), any(), eq("10001"), eq(dates));
        try (var lookup = mockStatic(PrintServiceLookup.class); var jobs = mockStatic(PrinterJob.class)) {
            lookup.when(() -> PrintServiceLookup.lookupPrintServices(null, null)).thenReturn(new PrintService[]{printer});
            jobs.when(PrinterJob::getPrinterJob).thenReturn(job);
            service.print(request(DocumentType.DETAILS));
            verify(service, never()).printReceipt(any(), any(), anyString(), anyList());
            verify(details).append(any(), any(), eq("10001"), eq(dates));
            verify(job).print();
        }
    }

    @Test void pdfModesNeverSilentlyPrintPaper() {
        for (String mode : List.of("PDF", "PDF_AND_PAPER")) {
            when(settings.get()).thenReturn(new KioskSettings("Hospital", "orange", "ALL", "", "", false, "Selected printer", mode));
            assertThrows(IllegalStateException.class, () -> service.print(request(DocumentType.DETAILS)));
        }
        verifyNoInteractions(job, details);
    }

    @Test void rejectsUnsupportedPaperAndRenderingFailureBeforeSpooling() throws Exception {
        try (var lookup = mockStatic(PrintServiceLookup.class); var jobs = mockStatic(PrinterJob.class)) {
            lookup.when(() -> PrintServiceLookup.lookupPrintServices(null, null)).thenReturn(new PrintService[]{printer});
            jobs.when(PrinterJob::getPrinterJob).thenReturn(job);
            when(job.validatePage(any())).thenReturn(new PageFormat());
            assertThrows(IllegalStateException.class, () -> service.print(request(DocumentType.DETAILS)));
            verifyNoInteractions(details);
            doAnswer(invocation -> {
                Book book = invocation.getArgument(0);
                book.append((graphics, format, index) -> { throw new PrinterException("Invalid page"); }, invocation.getArgument(1));
                return null;
            }).when(service).printReceipt(any(), any(), anyString(), anyList());
            assertThrows(PrinterException.class, () -> service.print(request(DocumentType.RECEIPT)));
            verify(job, never()).print();
        }
    }
}
