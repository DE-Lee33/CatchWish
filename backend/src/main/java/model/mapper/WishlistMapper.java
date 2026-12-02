package model.mapper;

import java.util.List;

import org.apache.ibatis.annotations.Param;

import model.dto.WishlistResponseDTO;
import model.dto.WishlistSectorOption;

public interface WishlistMapper {
    List<WishlistResponseDTO> selectWishlistByMemberId(@Param("memberId") Long memberId);

    List<WishlistSectorOption> selectSectorOptions(@Param("performanceId") Long performanceId);
}
