package com.hisaab.backups.service;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class BackupServiceTest {
    @Test
    @Timeout(5)
    void stalledDumpIsStoppedEvenWhenStdoutNeverCloses() throws IOException {
        Process stalled = new ProcessBuilder("sleep", "15").start();
        assertThatThrownBy(() -> BackupService.copyDump(stalled, OutputStream.nullOutputStream(), 100))
                .isInstanceOf(IOException.class).hasMessageContaining("timed out");
        assertThat(stalled.isAlive()).isFalse();
    }

    @Test
    void rejectsIncompleteArchive(@TempDir Path temp) throws IOException {
        Path broken = Files.createFile(temp.resolve("empty.zip"));
        assertThatThrownBy(() -> BackupService.verify(broken)).isInstanceOf(IOException.class);
    }
}
