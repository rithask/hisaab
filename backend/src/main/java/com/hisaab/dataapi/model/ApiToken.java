package com.hisaab.dataapi.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.AccessLevel;
import lombok.Setter;

import java.time.Instant;
import org.hibernate.annotations.Fetch;
import org.hibernate.annotations.FetchMode;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.Collections;

/**
 * A token an app or shortcut uses to reach the API. Each has exactly one {@link TokenJob} and the limits I chose
 * (categories, accounts, money in); only a hash of the token is stored. A revoked token is kept, so transactions
 * it added still say who added them.
 */
@Entity
@Getter
@Setter
public class ApiToken {
    /** In a category limit: uncategorised transactions. */
    public static final String UNCATEGORISED = "none";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String name;

    @Enumerated(EnumType.STRING)
    private TokenJob job;

    private String tokenHash;

    private String hint;

    @Setter(AccessLevel.NONE)
    private boolean categoriesRestricted;
    @Setter(AccessLevel.NONE)
    private boolean accountsRestricted;
    @Setter(AccessLevel.NONE)
    private boolean includeUncategorised;

    // The authenticated token leaves its transaction before the request is handled.
    @Getter(AccessLevel.NONE)
    @Setter(AccessLevel.NONE)
    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "api_token_category", joinColumns = @JoinColumn(name = "token_id"))
    @Column(name = "category_id")
    @Fetch(FetchMode.SUBSELECT)
    private Set<Long> categoryIds = new LinkedHashSet<>();

    @Getter(AccessLevel.NONE)
    @Setter(AccessLevel.NONE)
    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "api_token_account", joinColumns = @JoinColumn(name = "token_id"))
    @Column(name = "account_id")
    @Fetch(FetchMode.SUBSELECT)
    private Set<Long> accountIds = new LinkedHashSet<>();

    private boolean moneyIn;

    private boolean includeNotes = true;

    @Column(updatable = false)
    private Instant createdAt = Instant.now();

    private Instant lastUsedAt;

    private Instant revokedAt;

    public boolean isActive() {
        return revokedAt == null;
    }

    public void limitCategories(Set<String> selected) {
        categoriesRestricted = selected != null;
        includeUncategorised = selected != null && selected.contains(UNCATEGORISED);
        categoryIds.clear();
        if (selected != null) {
            for (String id : selected) {
                if (!UNCATEGORISED.equals(id)) categoryIds.add(Long.valueOf(id));
            }
        }
    }

    public void limitAccounts(Set<Long> selected) {
        accountsRestricted = selected != null;
        accountIds.clear();
        if (selected != null) accountIds.addAll(selected);
    }

    public Set<String> categoryLimit() {
        if (!categoriesRestricted) return null;
        Set<String> ids = new LinkedHashSet<>();
        for (Long id : categoryIds) ids.add(id.toString());
        if (includeUncategorised) ids.add(UNCATEGORISED);
        return ids;
    }

    public Set<Long> accountLimit() {
        return accountsRestricted ? Collections.unmodifiableSet(accountIds) : null;
    }

    public boolean allowsAccount(Long id) {
        return !accountsRestricted || accountIds.contains(id);
    }

    public boolean allowsCategory(Long id) {
        return !categoriesRestricted || (id == null ? includeUncategorised : categoryIds.contains(id));
    }
}
