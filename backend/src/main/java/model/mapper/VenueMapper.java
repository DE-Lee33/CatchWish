package model.mapper;

import java.util.List;

import model.dto.VenueResponseDTO;

public interface VenueMapper {
    List<VenueResponseDTO> selectVenueList();
}