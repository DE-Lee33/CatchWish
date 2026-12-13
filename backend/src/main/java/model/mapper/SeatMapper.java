package model.mapper;

import java.util.List;

import org.apache.ibatis.annotations.Param;

import model.domain.Seat;

public interface SeatMapper {
    List<Seat> selectSeatsByLayoutId(@Param("seatLayoutId") long seatLayoutId);
}