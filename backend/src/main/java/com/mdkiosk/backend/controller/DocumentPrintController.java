package com.mdkiosk.backend.controller;

import com.mdkiosk.backend.dto.ReceiptDto.PrintRequest;
import com.mdkiosk.backend.service.DocumentPrintService;
import com.mdkiosk.backend.service.QrSessionService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataAccessException;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.awt.print.PrinterException;
import java.util.Map;

@Slf4j
@RestController
@RequestMapping("/api/receipt")
@RequiredArgsConstructor
public class DocumentPrintController {
    private final DocumentPrintService printService;
    private final QrSessionService qrService;

    @PostMapping("/print")
    public ResponseEntity<?> print(@RequestBody PrintRequest request) {
        if (!qrService.validateToken(request.token())) {
            return error(401, "세션이 만료되었습니다. QR 코드를 다시 스캔해주세요.");
        }
        try {
            printService.print(request);
            return ResponseEntity.ok().header("Cache-Control", "no-store").body(Map.of(
                    "success", true, "message", "서버 프린터에 인쇄 작업을 전달했습니다. 출력물을 확인해주세요."));
        } catch (IllegalArgumentException e) {
            return error(400, e.getMessage());
        } catch (IllegalStateException e) {
            return error(409, e.getMessage());
        } catch (DataAccessException e) {
            log.error("Failed to load visit dates for printing", e);
            return error(503, "출력할 진료 내역을 확인하지 못했습니다. 데스크로 문의해주세요.");
        } catch (PrinterException e) {
            log.error("Failed to submit document print job", e);
            return error(503, "인쇄 처리 결과를 확인하지 못했습니다. 재시도 전에 데스크에서 출력 여부를 확인해주세요.");
        }
    }

    private ResponseEntity<?> error(int status, String message) {
        return ResponseEntity.status(status).header("Cache-Control", "no-store")
                .body(Map.of("success", false, "message", message));
    }
}
