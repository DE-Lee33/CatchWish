package model.manager;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

import org.springframework.stereotype.Service;

import common.error.ApiException;
import common.error.ErrorCode;
import model.dao.SeatDAO;
import model.dao.SeatLayoutDAO;
import model.dao.VenueDAO;
import model.domain.Seat;
import model.dto.SeatLayoutResponseDTO;
import model.dto.VenueTemplateResponse;
import model.dto.VenueTemplateResponse.TemplateSeat;
import model.dto.VenueTemplateResponse.TemplateSector;
import model.dto.VenueTemplateSummaryDTO;

@Service
public class VenueManager {
    private final VenueDAO venueDAO;
    private final SeatLayoutDAO seatLayoutDAO;
    private final SeatDAO seatDAO;

    public VenueManager(VenueDAO venueDAO, SeatLayoutDAO seatLayoutDAO, SeatDAO seatDAO) {
        this.venueDAO = venueDAO;
        this.seatLayoutDAO = seatLayoutDAO;
        this.seatDAO = seatDAO;
    }

    /** M19 템플릿 목록: 공연장 정보 + 템플릿 배치도 (배치도가 여러 개면 여러 줄) */
    public List<VenueTemplateSummaryDTO> findTemplateList() throws Exception {
        return venueDAO.selectTemplateList();
    }

    /** M19 템플릿 구조: 섹터별로 좌석을 묶어서 돌려준다. 템플릿이 아니거나 없으면 NOT_FOUND */
    public VenueTemplateResponse findTemplate(long seatLayoutId) throws Exception {
        VenueTemplateSummaryDTO summary = venueDAO.selectTemplateById(seatLayoutId);
        if (summary == null) {
            throw new ApiException(ErrorCode.NOT_FOUND, "템플릿을 찾을 수 없습니다.");
        }

        // 섹터 (id 순서 고정). 같은 섹터가 여러 번 나와도 한 번만 담는다
        Map<Long, String> sectorNames = new TreeMap<>();
        for (SeatLayoutResponseDTO row : seatLayoutDAO.selectLayoutWithSectors(seatLayoutId)) {
            sectorNames.put(row.getSectorId(), row.getSectorName());
        }

        // 좌석을 섹터별로 묶기 (SeatDAO가 sector_id, row_num, column_num 순으로 줌)
        Map<Long, List<TemplateSeat>> seatsBySector = new HashMap<>();
        for (Seat seat : seatDAO.selectSeatsByLayoutId(seatLayoutId)) {
            seatsBySector.computeIfAbsent(seat.getSectorId(), k -> new ArrayList<>())
                    .add(new TemplateSeat(seat.getRowNum(), seat.getColumnNum(), seat.getSeatNumber()));
        }

        List<TemplateSector> sectors = new ArrayList<>();
        for (Map.Entry<Long, String> e : sectorNames.entrySet()) {
            sectors.add(new TemplateSector(e.getValue(), seatsBySector.getOrDefault(e.getKey(), List.of())));
        }

        return new VenueTemplateResponse(summary.getVenueId(), summary.getVenueName(),
                summary.getVenueAddress(), summary.getVenueCapacity(),
                summary.getSeatLayoutId(), summary.getSeatLayoutName(), sectors);
    }
}