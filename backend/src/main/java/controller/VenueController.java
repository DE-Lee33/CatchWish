package controller;

import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import common.auth.LoginSession;
import jakarta.servlet.http.HttpServletRequest;
import model.dto.VenueTemplateResponse;
import model.dto.VenueTemplateSummaryDTO;
import model.manager.VenueManager;

@RestController
@RequestMapping("/api/venues/templates")
public class VenueController {

    private final VenueManager venueManager;

    public VenueController(VenueManager venueManager) {
        this.venueManager = venueManager;
    }

    @GetMapping
    public List<VenueTemplateSummaryDTO> listTemplates(HttpServletRequest request) throws Exception {
        LoginSession.require(request);
        return venueManager.findTemplateList();
    }

    @GetMapping("/{seatLayoutId}")
    public VenueTemplateResponse templateDetail(@PathVariable Long seatLayoutId,
            HttpServletRequest request) throws Exception {
        LoginSession.require(request);
        return venueManager.findTemplate(seatLayoutId);
    }
}