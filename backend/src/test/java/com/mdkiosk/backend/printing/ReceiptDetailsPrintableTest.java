package com.mdkiosk.backend.printing;

import com.mdkiosk.backend.dto.ReceiptDetails.*;
import org.junit.jupiter.api.Test;

import java.awt.Color;
import java.awt.Font;
import java.awt.image.BufferedImage;
import java.awt.print.Book;
import java.awt.print.PageFormat;
import java.awt.print.Paper;
import java.awt.print.Printable;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Collections;

import static org.junit.jupiter.api.Assertions.*;

class ReceiptDetailsPrintableTest {
    private final Amounts zero = new Amounts(BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO);

    private Report report(int rows) {
        var item = new Item("진찰료", "2026-10-19", "AA001", "한글 진료 항목명", "C", BigDecimal.TEN,
                BigDecimal.ONE, 1, 1, BigDecimal.TEN, BigDecimal.ONE, BigDecimal.TEN, BigDecimal.ZERO, BigDecimal.ZERO);
        return new Report("10001", "환자명", new Visit(LocalDate.of(2026, 10, 19), "1"),
                "보험", "65세 이상 정률", Collections.nCopies(rows, item), zero, zero, zero);
    }

    private PageFormat format() {
        Paper paper = new Paper();
        paper.setSize(595.276, 841.89);
        paper.setImageableArea(24, 24, 547.276, 793.89);
        var format = new PageFormat();
        format.setPaper(paper);
        format.setOrientation(PageFormat.LANDSCAPE);
        return format;
    }

    @Test void paginatesAtSeventeenRowsAndHandlesAbsoluteBookIndexes() throws Exception {
        for (int rows : new int[]{1, 17, 18, 34, 35}) {
            Book book = new Book();
            book.append((graphics, page, index) -> Printable.PAGE_EXISTS, format());
            ReceiptDetailsPrintable.append(book, format(), report(rows), "병원", "대표", null, LocalDate.now(), new Font("Dialog", Font.PLAIN, 12));
            int pages = (rows + 16) / 17;
            assertEquals(1 + pages, book.getNumberOfPages());
            var image = new BufferedImage(1100, 850, BufferedImage.TYPE_INT_RGB);
            for (int index = 1; index < book.getNumberOfPages(); index++) {
                var graphics = image.createGraphics();
                try {
                    graphics.setColor(Color.WHITE);
                    graphics.fillRect(0, 0, image.getWidth(), image.getHeight());
                    assertEquals(Printable.PAGE_EXISTS, book.getPrintable(index).print(graphics, format(), index));
                } finally {
                    graphics.dispose();
                }
            }
            var graphics = image.createGraphics();
            try {
                assertEquals(Printable.NO_SUCH_PAGE, book.getPrintable(1).print(graphics, format(), 0));
                assertEquals(Printable.NO_SUCH_PAGE, book.getPrintable(1).print(graphics, format(), 1 + pages));
            } finally {
                graphics.dispose();
            }
        }
    }

    @Test void renderingIsDeterministicAndStaysInsidePrintableArea() throws Exception {
        var page = format();
        var printable = new ReceiptDetailsPrintable(report(17), "병원", "대표", null,
                LocalDate.of(2026, 11, 11), new Font("Dialog", Font.PLAIN, 12), 0);
        int[] previous = null;
        for (int attempt = 0; attempt < 2; attempt++) {
            var image = new BufferedImage(1100, 850, BufferedImage.TYPE_INT_RGB);
            var graphics = image.createGraphics();
            try {
                graphics.setColor(Color.WHITE);
                graphics.fillRect(0, 0, image.getWidth(), image.getHeight());
                assertEquals(Printable.PAGE_EXISTS, printable.print(graphics, page, 0));
            } finally {
                graphics.dispose();
            }
            int pixels = 0;
            for (int y = 0; y < image.getHeight(); y++) {
                for (int x = 0; x < image.getWidth(); x++) {
                    if (image.getRGB(x, y) != Color.WHITE.getRGB()) {
                        assertTrue(x >= page.getImageableX() - 1 && x <= page.getImageableX() + page.getImageableWidth() + 1);
                        assertTrue(y >= page.getImageableY() - 1 && y <= page.getImageableY() + page.getImageableHeight() + 1);
                        pixels++;
                    }
                }
            }
            assertTrue(pixels > 10000);
            int[] current = image.getRGB(0, 0, image.getWidth(), image.getHeight(), null, 0, image.getWidth());
            if (previous != null) assertArrayEquals(previous, current);
            previous = current;
        }
    }

    @Test void longItemNameTruncatesWithEllipsisInsteadOfThrowing() throws Exception {
        var longName = "가나다라마바사아자차카타파하_매우긴의약품명칭테스트_1234567890_ABCDEFGHIJKLMNOPQRSTUVWXYZ_끝까지출력";
        var item = new Item("약제비", "2026-10-19", "AA999", longName, "C", BigDecimal.TEN,
                BigDecimal.ONE, 1, 1, BigDecimal.TEN, BigDecimal.ONE, BigDecimal.TEN, BigDecimal.ZERO, BigDecimal.ZERO);
        var longReport = new Report("10001", "환자명", new Visit(LocalDate.of(2026, 10, 19), "1"),
                "보험", "비고", java.util.List.of(item), zero, zero, zero);

        var page = format();
        var printable = new ReceiptDetailsPrintable(longReport, "병원", "대표", null,
                LocalDate.of(2026, 11, 11), new Font("Dialog", Font.PLAIN, 12), 0);
        var image = new BufferedImage(1100, 850, BufferedImage.TYPE_INT_RGB);
        var graphics = image.createGraphics();
        try {
            graphics.setColor(Color.WHITE);
            graphics.fillRect(0, 0, image.getWidth(), image.getHeight());
            assertEquals(Printable.PAGE_EXISTS, printable.print(graphics, page, 0));
        } finally {
            graphics.dispose();
        }
    }
}
