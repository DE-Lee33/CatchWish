package model.mapper;

import java.util.List;

import org.apache.ibatis.annotations.Param;

import model.dto.SeatLayoutResponseDTO;

public interface SeatLayoutMapper {
    List<SeatLayoutResponseDTO> selectLayoutWithSectors(@Param("seatLayoutId") long seatLayoutId);
}