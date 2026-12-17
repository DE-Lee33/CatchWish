package model.dto;

import java.util.List;

public record VenueTemplateResponse(
        long venueId,
        String venueName,
        String venueAddress,
        int venueCapacity,
        long seatLayoutId,
        String seatLayoutName,
        List<TemplateSector> sectors) {

    public record TemplateSector(String sectorName, List<TemplateSeat> seats) {
    }

    public record TemplateSeat(String rowNum, long columnNum, String seatNumber) {
    }
}