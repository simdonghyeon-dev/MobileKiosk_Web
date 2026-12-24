package com.mdkiosk.backend.printing;

import com.mdkiosk.backend.dto.ReceiptDetails.Amounts;
import com.mdkiosk.backend.dto.ReceiptDetails.Item;
import com.mdkiosk.backend.dto.ReceiptDetails.Report;

import java.awt.Color;
import java.awt.Font;
import java.awt.Graphics;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.awt.print.Book;
import java.awt.print.PageFormat;
import java.awt.print.Printable;
import java.awt.print.PrinterException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.List;

public final class ReceiptDetailsPrintable implements Printable {
    private static final double WIDTH = 1050;
    private static final double HEIGHT = 760;
    private static final int ROWS_PER_PAGE = 17;
    private static final int ROW_HEIGHT = 22;
    private static final int TABLE_TOP = 150;
    private static final int HEADER_HEIGHT = 50;
    private static final int[] COLUMNS = {96, 82, 90, 166, 81, 54, 46, 34, 75, 80, 85, 88, 73};
    private static final String[] HEADERS = {"항목", "진료일자", "코드", "명칭", "단가", "투여량", "횟수", "일수",
            "총액", "본인부담금", "공단부담금", "전액본인부담", "비급여"};
    private final Report report;
    private final String hospitalName;
    private final String representative;
    private final BufferedImage stamp;
    private final LocalDate issueDate;
    private final Font font;
    private final int pageCount;
    private final int bookStart;

    public ReceiptDetailsPrintable(Report report, String hospitalName, String representative,
                                   BufferedImage stamp, LocalDate issueDate, Font font, int bookStart) {
        this.report = report;
        this.hospitalName = hospitalName;
        this.representative = representative;
        this.stamp = stamp;
        this.issueDate = issueDate;
        this.font = font;
        this.bookStart = bookStart;
        this.pageCount = Math.max(1, (report.items().size() + ROWS_PER_PAGE - 1) / ROWS_PER_PAGE);
    }

    public static void append(Book book, PageFormat format, Report report, String hospitalName,
                              String representative, BufferedImage stamp, LocalDate issueDate, Font font) {
        var printable = new ReceiptDetailsPrintable(report, hospitalName, representative, stamp, issueDate, font, book.getNumberOfPages());
        book.append(printable, format, printable.pageCount);
    }

    public int pageCount() { return pageCount; }

    @Override
    public int print(Graphics graphics, PageFormat format, int pageIndex) throws PrinterException {
        int page = pageIndex - bookStart;
        if (page < 0 || page >= pageCount) return NO_SUCH_PAGE;
        if (format.getImageableWidth() <= 0 || format.getImageableHeight() <= 0) {
            throw new PrinterException("Invalid printable area");
        }
        Graphics2D g = (Graphics2D) graphics.create();
        try {
            g.translate(format.getImageableX(), format.getImageableY());
            double scale = Math.min(format.getImageableWidth() / WIDTH, format.getImageableHeight() / HEIGHT);
            g.scale(scale, scale);
            g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
            g.setColor(Color.BLACK);
            g.setFont(font.deriveFont(10f));
            text(g, "■ [별지 제1호 서식] 진료비 세부산정내역 서식 (제2조제1항 관련)", 0, 0, 680, 20, false);
            g.setFont(font.deriveFont(Font.BOLD, 25f));
            text(g, "진료비 세부산정내역 (외래)", 160, 25, 730, 42, false);
            g.setFont(font.deriveFont(12f));
            text(g, "차트번호: " + report.chartNo(), 0, 78, 260, 24, false);
            text(g, "수진자명: " + report.patientName(), 270, 78, 270, 24, false);
            text(g, "진료기간: " + report.visit().date(), 550, 78, 300, 24, false);
            text(g, "일련번호: " + report.visit().serial(), 850, 78, 200, 24, false);
            text(g, "환자구분: " + report.insurance(), 0, 108, 330, 24, false);
            text(g, "비고: " + report.remarks(), 330, 108, 720, 24, false);
            header(g);
            int start = page * ROWS_PER_PAGE;
            int end = Math.min(start + ROWS_PER_PAGE, report.items().size());
            for (int i = start; i < end; i++) row(g, report.items().get(i), TABLE_TOP + HEADER_HEIGHT + (i - start) * ROW_HEIGHT);
            int bottom = TABLE_TOP + HEADER_HEIGHT + ROWS_PER_PAGE * ROW_HEIGHT;
            if (page == pageCount - 1) totals(g, bottom + 7);
            else text(g, "다음 페이지에 계속됩니다.", 0, bottom + 7, WIDTH, 26, false);
            g.setFont(font.deriveFont(12f));
            text(g, "신청인: " + report.patientName() + "     관계: 본인", 0, 670, 520, 24, false);
            text(g, "발급일: " + issueDate + "     " + (page + 1) + " / " + pageCount, 610, 670, 440, 24, true);
            text(g, "요양기관: " + hospitalName, 0, 704, 620, 26, false);
            text(g, "대표자: " + representative, 620, 704, 330, 26, false);
            if (stamp != null) {
                double ratio = Math.min(70.0 / stamp.getWidth(), 60.0 / stamp.getHeight());
                g.drawImage(stamp, 955, 690, (int) (stamp.getWidth() * ratio), (int) (stamp.getHeight() * ratio), null);
            }
            g.drawLine(0, 750, (int) WIDTH, 750);
        } finally {
            g.dispose();
        }
        return PAGE_EXISTS;
    }

    private void header(Graphics2D g) {
        g.setFont(font.deriveFont(Font.BOLD, 10.5f));
        int x = 0;
        for (int i = 0; i < COLUMNS.length; i++) {
            int width = COLUMNS[i];
            g.drawRect(x, TABLE_TOP, width, HEADER_HEIGHT);
            text(g, HEADERS[i], x + 3, TABLE_TOP + 8, width - 6, 24, false);
            if (i == 9 || i == 10) text(g, "급여", x + 3, TABLE_TOP + 29, width - 6, 18, false);
            x += width;
        }
    }

    private void row(Graphics2D g, Item item, int y) {
        g.setFont(font.deriveFont(10.5f));
        var values = List.of(item.category(), item.date(), item.code(), item.name(), money(item.price()),
                item.quantity().setScale(4, RoundingMode.HALF_EVEN).toPlainString(), Integer.toString(item.times()),
                Integer.toString(item.days()), money(item.amount()), money(item.patient()), money(item.insurer()),
                money(item.full()), money(item.uncovered()));
        int x = 0;
        for (int i = 0; i < values.size(); i++) {
            g.drawRect(x, y, COLUMNS[i], ROW_HEIGHT);
            text(g, values.get(i), x + 3, y, COLUMNS[i] - 6, ROW_HEIGHT, i >= 4);
            x += COLUMNS[i];
        }
    }

    private void totals(Graphics2D g, int y) {
        g.setFont(font.deriveFont(11f));
        List<Amounts> values = List.of(report.raw(), report.adjustments(), report.totals());
        List<String> labels = List.of("합계", "조정금액", "최종 합계");
        int amountX = 649;
        for (int i = 0; i < values.size(); i++) {
            var value = values.get(i);
            text(g, labels.get(i), 0, y + i * 23, amountX, 23, false);
            List<BigDecimal> amounts = List.of(value.total(), value.patient(), value.insurer(), value.full(), value.uncovered());
            int x = amountX;
            for (int col = 8; col < 13; col++) {
                g.drawRect(x, y + i * 23, COLUMNS[col], 23);
                text(g, amounts.get(col - 8).setScale(1, RoundingMode.HALF_EVEN).toPlainString(),
                        x + 2, y + i * 23, COLUMNS[col] - 4, 23, true);
                x += COLUMNS[col];
            }
        }
    }

    private String money(BigDecimal value) {
        return String.format(java.util.Locale.US, "%,.0f", value);
    }

    private void text(Graphics2D g, String rawValue, double x, double y, double width, double height, boolean right) {
        String value = rawValue == null ? "" : rawValue;
        Graphics2D cell = (Graphics2D) g.create();
        try {
            cell.clip(new java.awt.geom.Rectangle2D.Double(x, y, width, height));
            Font base = cell.getFont();
            float size = base.getSize2D();
            while (cell.getFontMetrics().stringWidth(value) > width && size > 7f) {
                size -= 0.5f;
                cell.setFont(base.deriveFont(size));
            }
            if (cell.getFontMetrics().stringWidth(value) > width) {
                // Wrap long medicine names without letting text overwrite adjacent monetary columns.
                int split = value.length();
                while (split > 1 && cell.getFontMetrics().stringWidth(value.substring(0, split)) > width) split--;
                cell.drawString(value.substring(0, split), (float) x, (float) (y + height / 2 - 1));
                String rest = value.substring(split);
                if (cell.getFontMetrics().stringWidth(rest) > width) {
                    String ellipsis = "...";
                    int end = rest.length();
                    while (end > 0 && cell.getFontMetrics().stringWidth(rest.substring(0, end) + ellipsis) > width) {
                        end--;
                    }
                    rest = end > 0 ? rest.substring(0, end) + ellipsis : ellipsis;
                }
                cell.drawString(rest, (float) x, (float) (y + height - 2));
            } else {
                double dx = right ? width - cell.getFontMetrics().stringWidth(value) : 0;
                cell.drawString(value, (float) (x + dx), (float) (y + (height - cell.getFontMetrics().getHeight()) / 2 + cell.getFontMetrics().getAscent()));
            }
        } finally {
            cell.dispose();
        }
    }
}
