package model.manager;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertThrows;

import java.util.List;

import org.junit.Test;

import common.error.ApiException;
import common.error.ErrorCode;
import model.dao.PerformanceDAO;
import model.domain.Performance;
import model.domain.SeatGrade;
import model.domain.enums.ApprovalStatus;
import model.dto.PerformanceDetailResponse;

public class PerformanceManagerTest {

	// DB 없이 Manager가 DAO에 무엇을 넘기는지만 확인하려고 받은 값을 기억하는 가짜 DAO
	private static class FakePerformanceDAO extends PerformanceDAO {
		String keyword;
		String genre;
		int page;
		int size;
		Performance found;
		List<SeatGrade> gradeList = List.of(new SeatGrade(3L, "R석", 88000));

		// 검색을 안 부르는 테스트라 매퍼는 필요 없다
		FakePerformanceDAO() {
			super(null);
		}

		@Override
		public List<Performance> findApprovedList(String genre, int page, int size) {
			this.genre = genre;
			this.page = page;
			this.size = size;
			return List.of();
		}

		@Override
		public List<Performance> search(String keyword, String genre, int page, int size) {
			this.keyword = keyword;
			this.genre = genre;
			this.page = page;
			this.size = size;
			return List.of();
		}

		@Override
		public Performance findById(long performanceId) {
			return found;
		}

		@Override
		public List<SeatGrade> findGradeList(long performanceId) {
			return gradeList;
		}
	}

	private final FakePerformanceDAO performanceDAO = new FakePerformanceDAO();

	private final PerformanceManager performanceManager = new PerformanceManager(performanceDAO, null, null, null, null);

	@Test
	public void 장르와_페이지를_한_페이지_10개로_DAO에_넘긴다() throws Exception {
		performanceManager.findPerformanceList("CONCERT", 2);

		assertEquals("CONCERT", performanceDAO.genre);
		assertEquals(2, performanceDAO.page);
		assertEquals(10, performanceDAO.size);
	}

	@Test
	public void 페이지가_1보다_작으면_BAD_REQUEST() {
		ApiException ex = assertThrows(ApiException.class, () -> performanceManager.findPerformanceList(null, 0));
		assertEquals(ErrorCode.BAD_REQUEST, ex.getErrorCode());
	}

	@Test
	public void 검색어와_장르_페이지를_한_페이지_10개로_DAO에_넘긴다() throws Exception {
		performanceManager.searchPerformances("별빛", "MUSICAL", 3);

		assertEquals("별빛", performanceDAO.keyword);
		assertEquals("MUSICAL", performanceDAO.genre);
		assertEquals(3, performanceDAO.page);
		assertEquals(10, performanceDAO.size);
	}

	@Test
	public void 검색_페이지가_1보다_작으면_BAD_REQUEST() {
		ApiException ex = assertThrows(ApiException.class, () -> performanceManager.searchPerformances("별빛", null, 0));
		assertEquals(ErrorCode.BAD_REQUEST, ex.getErrorCode());
	}

	// 공연 등록자는 5번 회원
	private Performance performance(ApprovalStatus approvalStatus) {
		Performance performance = new Performance();
		performance.setPerformanceId(3L);
		performance.setRegistrantId(5L);
		performance.setApprovalStatus(approvalStatus);
		return performance;
	}

	@Test
	public void 승인된_공연은_비로그인도_등급과_함께_본다() throws Exception {
		performanceDAO.found = performance(ApprovalStatus.APPROVED);

		PerformanceDetailResponse response = performanceManager.findPerformance(3L, null);

		assertSame(performanceDAO.found, response.performance());
		assertSame(performanceDAO.gradeList, response.gradeList());
	}

	@Test
	public void 없는_공연이면_NOT_FOUND() {
		ApiException ex = assertThrows(ApiException.class, () -> performanceManager.findPerformance(3L, 5L));
		assertEquals(ErrorCode.NOT_FOUND, ex.getErrorCode());
	}

	@Test
	public void 심사중_공연을_다른_회원이_보면_NOT_FOUND() {
		performanceDAO.found = performance(ApprovalStatus.PENDING);

		ApiException ex = assertThrows(ApiException.class, () -> performanceManager.findPerformance(3L, 99L));
		assertEquals(ErrorCode.NOT_FOUND, ex.getErrorCode());
	}

	@Test
	public void 반려된_공연을_비로그인으로_보면_NOT_FOUND() {
		performanceDAO.found = performance(ApprovalStatus.REJECTED);

		ApiException ex = assertThrows(ApiException.class, () -> performanceManager.findPerformance(3L, null));
		assertEquals(ErrorCode.NOT_FOUND, ex.getErrorCode());
	}

	@Test
	public void 심사중_공연도_등록자_본인은_본다() throws Exception {
		performanceDAO.found = performance(ApprovalStatus.PENDING);

		PerformanceDetailResponse response = performanceManager.findPerformance(3L, 5L);

		assertSame(performanceDAO.found, response.performance());
	}
}
