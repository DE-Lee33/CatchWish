package model.dto;

import java.util.List;

public record PresaleStatusResponse(List<PresalePeriod> periods, boolean verified) {}