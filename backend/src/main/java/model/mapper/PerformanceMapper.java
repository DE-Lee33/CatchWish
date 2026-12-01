package model.mapper;

import java.util.List;

import org.apache.ibatis.annotations.Param;

import model.domain.Performance;
import model.domain.enums.ApprovalStatus;

// SQL은 resources/mapper/PerformanceMapper.xml. PerformanceDAO만 부른다
public interface PerformanceMapper {
    List<Performance> selectSearchList(@Param("keyword") String keyword, @Param("genre") String genre,
            @Param("status") ApprovalStatus status, @Param("startRow") int startRow, @Param("endRow") int endRow);

    int countSearch(@Param("keyword") String keyword, @Param("genre") String genre,
            @Param("status") ApprovalStatus status);
}
