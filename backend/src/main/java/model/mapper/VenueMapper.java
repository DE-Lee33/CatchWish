package model.mapper;

import java.util.List;

import org.apache.ibatis.annotations.Param;

import model.dto.VenueResponseDTO;
import model.dto.VenueTemplateSummaryDTO;

public interface VenueMapper {
    List<VenueResponseDTO> selectVenueList();
    
    List<VenueTemplateSummaryDTO> selectTemplateList();

    VenueTemplateSummaryDTO selectTemplateById(@Param("seatLayoutId") long seatLayoutId);
}