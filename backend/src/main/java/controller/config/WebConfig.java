package controller.config;

import java.io.IOException;
import java.io.UncheckedIOException;

import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;

import common.auth.LoginCheckInterceptor;
import model.storage.FileStorage;

/**
 * Spring MVC 기본 설정.
 * - @EnableWebMvc: JSON 변환(Jackson), @RequestBody/@ResponseBody 등 MVC 기능 활성화
 * - @ComponentScan: controller, model.manager, model.dao, model.storage,
 *   common, scheduler 패키지의 컴포넌트 탐색
 *
 * - 로그인 확인 인터셉터: /api/** 중 @LoginRequired가 붙은 메서드만 검사
 * - 업로드 포스터: /upload/poster/** → FileStorage 포스터 폴더
 * CORS는 Vite 프록시를 쓰므로 설정하지 않는다 (수정사항 12).
 */
@Configuration
@EnableWebMvc
@EnableScheduling
@ComponentScan(basePackages = {
    "controller",
    "model.manager",
    "model.dao",
    "model.storage",
    "common",
    "scheduler"
})
public class WebConfig implements WebMvcConfigurer {

    private final FileStorage fileStorage;

    public WebConfig(FileStorage fileStorage) {
        this.fileStorage = fileStorage;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new LoginCheckInterceptor()).addPathPatterns("/api/**");
    }

    // 업로드한 포스터를 DB에 적힌 주소(/upload/poster/...)로 내려준다. 대관 증빙(/upload/proof)은 심사용 비공개라 열지 않는다
    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        try {
            registry.addResourceHandler("/upload/poster/**").addResourceLocations(fileStorage.posterLocation());
        } catch (IOException e) {
            // 폴더를 못 만들면 포스터가 전부 깨지므로 서버 시작 단계에서 바로 알린다
            throw new UncheckedIOException(e);
        }
    }
}
