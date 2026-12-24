package com.mdkiosk.backend.service;

import com.mdkiosk.backend.dto.ReceiptDetails.Report;
import com.mdkiosk.backend.printing.ReceiptDetailsPrintable;
import com.mdkiosk.backend.repository.PatientRepository;
import com.mdkiosk.backend.repository.ReceiptDetailsRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.imageio.ImageIO;
import java.awt.Font;
import java.awt.image.BufferedImage;
import java.awt.print.Book;
import java.awt.print.PageFormat;
import java.io.IOException;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;

@Service
public class ReceiptDetailsService {
    private final ReceiptDetailsRepository repository;
    private final PatientRepository patients;
    private final ReceiptDetailsCalculator calculator;
    private final KioskSettingsService settings;
    private final String representative;
    private final String stampFile;
    private final String fontName;
    private final boolean excludeFreeFilter;

    public ReceiptDetailsService(ReceiptDetailsRepository repository, PatientRepository patients,
                                 ReceiptDetailsCalculator calculator, KioskSettingsService settings,
                                 @Value("${app.print.representative:}") String representative,
                                 @Value("${app.print.stamp-file:}") String stampFile,
                                 @Value("${app.print.font:Malgun Gothic}") String fontName,
                                 @Value("${app.print.exclude-free-filter:false}") boolean excludeFreeFilter) {
        this.repository = repository;
        this.patients = patients;
        this.calculator = calculator;
        this.settings = settings;
        this.representative = representative;
        this.stampFile = stampFile;
        this.fontName = fontName;
        this.excludeFreeFilter = excludeFreeFilter;
    }

    public void append(Book document, PageFormat format, String chartNo, List<String> dates) {
        if (representative.isBlank()) throw new IllegalStateException("서버의 app.print.representative에 병원 대표자를 설정해주세요.");
        String hospitalName = settings.get().hospitalName();
        if (hospitalName.isBlank()) throw new IllegalStateException("환경 설정에 병원 이름을 저장해주세요.");
        var patient = patients.findByChartNo(chartNo).stream().filter(value -> "A1".equals(value.getHospitalCode())).toList();
        if (patient.size() != 1) throw new IllegalStateException("세부내역서의 환자 정보를 하나로 확인하지 못했습니다.");
        var person = patient.get(0);
        if (person.getName() == null || person.getName().isBlank()) throw new IllegalStateException("환자 성명을 확인하지 못했습니다.");
        LocalDate birthDate;
        try {
            String value = person.getBirthDate();
            if (value == null || value.isBlank()) throw new IllegalStateException("환자 생년월일이 없어 세부내역서를 계산할 수 없습니다.");
            birthDate = value.matches("\\d{8}") ? LocalDate.parse(value, DateTimeFormatter.BASIC_ISO_DATE) : LocalDate.parse(value);
        } catch (DateTimeParseException e) {
            throw new IllegalStateException("환자 생년월일 형식을 확인해주세요.", e);
        }
        List<Report> reports = new ArrayList<>();
        var visits = repository.findVisits(chartNo);
        for (String date : dates) {
            var selected = visits.stream().filter(visit -> visit.date().toString().equals(date)).toList();
            if (selected.isEmpty()) throw new IllegalStateException("선택한 진료일의 수납 일련번호를 찾을 수 없습니다.");
            for (var visit : selected) {
                reports.add(calculator.calculate(chartNo, person.getName(), birthDate, visit,
                        repository.load(chartNo, visit), excludeFreeFilter));
            }
        }
        BufferedImage stamp = loadStamp();
        Font font = new Font(fontName, Font.PLAIN, 12);
        if (font.canDisplayUpTo("진료비 세부산정내역") != -1) throw new IllegalStateException("서버에 한글 인쇄 글꼴을 설치하고 app.print.font를 설정해주세요.");
        LocalDate issueDate = LocalDate.now(ZoneId.of("Asia/Seoul"));
        for (Report report : reports) {
            ReceiptDetailsPrintable.append(document, format, report, hospitalName, representative, stamp, issueDate, font);
        }
    }

    private BufferedImage loadStamp() {
        if (stampFile.isBlank()) return null;
        try {
            BufferedImage image = ImageIO.read(Path.of(stampFile).toFile());
            if (image == null) throw new IllegalStateException("병원 직인 이미지 형식을 확인해주세요.");
            return image;
        } catch (IOException e) {
            throw new IllegalStateException("병원 직인 이미지를 읽지 못했습니다. app.print.stamp-file을 확인해주세요.", e);
        }
    }
}
