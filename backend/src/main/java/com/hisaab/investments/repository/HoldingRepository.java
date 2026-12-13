package com.hisaab.investments.repository;

import com.hisaab.investments.model.AssetType;
import com.hisaab.investments.model.Holding;
import org.springframework.data.jpa.repository.JpaRepository;

import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface HoldingRepository extends JpaRepository<Holding, Long> {
    Optional<Holding> findByAssetTypeAndSymbol(AssetType assetType, String symbol);

    List<Holding> findAllByOrderByAssetTypeAscNameAsc();

    // A quote can arrive after a user edits, replaces or deletes the holding.
    @Modifying
    @Query("""
            update Holding h set h.lastPrice = :price, h.prevClose = :previous, h.priceAsOf = :asOf,
                h.name = case when h.name is null or h.name = h.symbol then coalesce(:name, h.name) else h.name end
            where h.id = :id and h.symbol = :symbol and h.assetType = :type
              and coalesce(h.exchange, 'NSE') = :exchange and (h.priceAsOf is null or h.priceAsOf < :asOf)
            """)
    int updateQuote(Long id, String symbol, AssetType type, String exchange, BigDecimal price,
                    BigDecimal previous, Instant asOf, String name);

    List<Holding> findByAssetType(AssetType assetType);
}
