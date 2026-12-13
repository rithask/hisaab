package com.hisaab.investments.dto;

import java.util.List;

public record HoldingPreviewResponse(List<String> added, List<String> updated, List<String> removed,
                                     List<String> skipped, String revision) {}
