package model.mapper;

import java.sql.Timestamp;
import java.util.List;

import org.apache.ibatis.annotations.Param;

public interface PresaleCodeMapper {
    // DB에서 읽은 시작·종료 시각을 DAO에서 밀리초로 변환할 수 있도록 Timestamp로 받는다.
    record PeriodRow(Timestamp startAt, Timestamp endAt) {}

    List<PeriodRow> selectPeriods(@Param("performanceId") long performanceId);
}