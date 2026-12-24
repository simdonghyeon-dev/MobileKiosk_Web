package com.mdkiosk.backend.service;

import com.mdkiosk.backend.dto.ReceiptDto.DocumentType;
import com.mdkiosk.backend.dto.ReceiptDto.PrintRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import javax.print.PrintServiceLookup;
import java.awt.print.Book;
import java.awt.print.PageFormat;
import java.awt.print.PrinterException;
import java.awt.print.PrinterJob;
import java.awt.print.Paper;
import java.util.Arrays;
import java.util.List;

@Service
@RequiredArgsConstructor
public class DocumentPrintService {
    private final KioskSettingsService settingsService;
    private final KioskBizService bizService;
    private final ReceiptDetailsService detailsService;

    public void print(PrintRequest request) throws PrinterException {
        if (request == null || request.chartNo() == null || request.chartNo().isBlank() || request.chartNo().length() > 13
                || request.documentType() == null || request.visitDates() == null || request.visitDates().isEmpty()
                || request.visitDates().stream().anyMatch(date -> date == null || !date.matches("\\d{4}-\\d{2}-\\d{2}"))) {
            throw new IllegalArgumentException("차트번호, 진료일과 출력 서류를 확인해주세요.");
        }
        List<String> dates = request.visitDates().stream().distinct().sorted().toList();
        if (!bizService.getVisitDates(request.chartNo()).containsAll(dates)) {
            throw new IllegalArgumentException("선택한 진료일이 환자의 진료 내역에 없습니다.");
        }
        var settings = settingsService.get();
        if (!"PAPER".equals(settings.printOutputMode())) {
            throw new IllegalStateException("PDF 생성 기능은 아직 연결되지 않았습니다. 부가 설정에서 종이 출력을 선택해주세요.");
        }
        String printerName = settings.printerName();
        if (printerName.isBlank()) {
            throw new IllegalStateException("환경 설정에서 프린터를 선택하고 저장해주세요.");
        }
        var printer = Arrays.stream(PrintServiceLookup.lookupPrintServices(null, null))
                .filter(service -> service.getName().equals(printerName))
                .findFirst()
                .orElseThrow(() -> new IllegalStateException("설정된 프린터를 찾을 수 없습니다. 서버의 프린터 연결을 확인해주세요."));

        PrinterJob job = PrinterJob.getPrinterJob();
        job.setPrintService(printer);
        job.setCopies(1);
        job.setJobName("Kiosk documents");
        Book document = new Book();
        PageFormat pageFormat = job.defaultPage();
        if (request.documentType() != DocumentType.DETAILS) {
            printReceipt(document, pageFormat, request.chartNo(), dates);
            if (document.getNumberOfPages() == 0) {
                throw new IllegalStateException("영수증 출력 양식이 준비되지 않았습니다. 데스크로 문의해주세요.");
            }
        }
        if (request.documentType() != DocumentType.RECEIPT) {
            int receiptPages = document.getNumberOfPages();
            Paper paper = new Paper();
            paper.setSize(210 / 25.4 * 72, 297 / 25.4 * 72);
            paper.setImageableArea(24, 24, paper.getWidth() - 48, paper.getHeight() - 48);
            PageFormat detailsFormat = new PageFormat();
            detailsFormat.setPaper(paper);
            detailsFormat.setOrientation(PageFormat.LANDSCAPE);
            detailsFormat = job.validatePage(detailsFormat);
            if (detailsFormat.getOrientation() != PageFormat.LANDSCAPE
                    || Math.abs(detailsFormat.getWidth() - 297 / 25.4 * 72) > 3
                    || Math.abs(detailsFormat.getHeight() - 210 / 25.4 * 72) > 3) {
                throw new IllegalStateException("세부내역서는 가로 A4 용지를 지원하는 프린터가 필요합니다.");
            }
            printDetails(document, detailsFormat, request.chartNo(), dates);
            if (document.getNumberOfPages() == receiptPages) {
                throw new IllegalStateException("세부내역서 출력 양식이 준비되지 않았습니다. 데스크로 문의해주세요.");
            }
        }
        job.setPageable(document);
        // Validate every page before the spooler can produce a partial document.
        var preview = new java.awt.image.BufferedImage(1200, 900, java.awt.image.BufferedImage.TYPE_INT_RGB);
        for (int index = 0; index < document.getNumberOfPages(); index++) {
            var graphics = preview.createGraphics();
            try {
                if (document.getPrintable(index).print(graphics, document.getPageFormat(index), index)
                        != java.awt.print.Printable.PAGE_EXISTS) {
                    throw new IllegalStateException("세부내역서 인쇄 페이지를 확인하지 못했습니다.");
                }
            } finally {
                graphics.dispose();
            }
        }
        job.print();
    }

    void printReceipt(Book document, PageFormat pageFormat, String chartNo, List<String> visitDates) {
    }

    void printDetails(Book document, PageFormat pageFormat, String chartNo, List<String> visitDates) {
        detailsService.append(document, pageFormat, chartNo, visitDates);
    }
}
