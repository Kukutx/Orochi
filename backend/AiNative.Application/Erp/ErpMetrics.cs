using AiNative.Application.Abstractions;
using AiNative.Application.Analytics;
using AiNative.Contracts.Analytics;
using AiNative.Domain.Erp;

namespace AiNative.Application.Erp;

internal sealed class SalesShippedMetric(IAppDbContext db, MetricLabels labels) : PlatformMetric
{
    public override string Key => "erp.sales_shipped";

    public override string ModuleKey => ErpModule.ModuleKey;

    public override string Name => L("metrics.shippedAmount");

    public override string Description => L("hints.metricShipped");

    public override string RequiredFeature => ErpFeatures.View;

    public override MetricUnit Unit => MetricUnit.Amount;

    public override IReadOnlyList<MetricDimension> Dimensions =>
    [
        new("company", L("fields.company"), EmptyLabel: L("metrics.unknownCustomer")),
        new("product", L("metrics.product")),
        new("owner", L("fields.owner"), EmptyLabel: L("metrics.noOwner")),
    ];

    public override Task<IReadOnlyList<MetricSample>> SampleAsync(MetricScope scope, CancellationToken cancellationToken)
        => ErpSalesRows.Of(db, scope, grossProfit: false).ByDayAsync(scope.TimeZone, cancellationToken);

    public override Task<IReadOnlyDictionary<string, string>> LabelsAsync(string dimension, IReadOnlyCollection<string> keys, CancellationToken cancellationToken)
        => ErpSalesRows.LabelsAsync(labels, dimension, keys, cancellationToken);
}

internal sealed class GrossProfitMetric(IAppDbContext db, MetricLabels labels) : PlatformMetric
{
    public override string Key => "erp.gross_profit";

    public override string ModuleKey => ErpModule.ModuleKey;

    public override string Name => L("metrics.grossProfit");

    public override string Description => L("hints.metricGrossProfit");

    public override string RequiredFeature => ErpFeatures.View;

    public override MetricUnit Unit => MetricUnit.Amount;

    public override IReadOnlyList<MetricDimension> Dimensions =>
    [
        new("company", L("fields.company"), EmptyLabel: L("metrics.unknownCustomer")),
        new("product", L("metrics.product")),
        new("owner", L("fields.owner"), EmptyLabel: L("metrics.noOwner")),
    ];

    public override Task<IReadOnlyList<MetricSample>> SampleAsync(MetricScope scope, CancellationToken cancellationToken)
        => ErpSalesRows.Of(db, scope, grossProfit: true).ByDayAsync(scope.TimeZone, cancellationToken);

    public override Task<IReadOnlyDictionary<string, string>> LabelsAsync(string dimension, IReadOnlyCollection<string> keys, CancellationToken cancellationToken)
        => ErpSalesRows.LabelsAsync(labels, dimension, keys, cancellationToken);
}

/// <summary>
/// 发货金额与毛利共用的采样：发货单为正、销售退货单为负，按单据明细拆到产品，客户和负责人取自订单。
/// </summary>
internal static class ErpSalesRows
{
    public static IQueryable<MetricRow> Of(IAppDbContext db, MetricScope scope, bool grossProfit)
    {
        var lines = from d in db.ErpStockDocuments
                    where (d.Kind == ErpStockDocumentKind.Shipment || d.Kind == ErpStockDocumentKind.SalesReturn) && d.CreatedAt >= scope.From && d.CreatedAt < scope.To
                    join o in db.ErpSalesOrders on d.SalesOrderId equals o.Id
                    from l in d.Lines
                    where !grossProfit || l.CostCurrency == d.Currency
                    select new
                    {
                        d.CreatedAt,
                        d.Currency,
                        o.CompanyId,
                        o.OwnerUserId,
                        l.ProductId,
                        Value = (d.Kind == ErpStockDocumentKind.Shipment ? 1 : -1) * (grossProfit ? l.Amount - l.CostAmount : l.Amount),
                    };
        return scope.Breakdown switch
        {
            "company" => lines.Select(x => new MetricRow { At = x.CreatedAt, Group = x.CompanyId.ToString()!, Currency = x.Currency, Value = x.Value }),
            "owner" => lines.Select(x => new MetricRow { At = x.CreatedAt, Group = x.OwnerUserId.ToString()!, Currency = x.Currency, Value = x.Value }),
            "product" => lines.Select(x => new MetricRow { At = x.CreatedAt, Group = x.ProductId.ToString(), Currency = x.Currency, Value = x.Value }),
            _ => lines.Select(x => new MetricRow { At = x.CreatedAt, Currency = x.Currency, Value = x.Value }),
        };
    }

    public static Task<IReadOnlyDictionary<string, string>> LabelsAsync(MetricLabels labels, string dimension, IReadOnlyCollection<string> keys, CancellationToken cancellationToken)
        => dimension switch
        {
            "company" => labels.CompaniesAsync(keys, cancellationToken),
            "product" => labels.ProductsAsync(keys, cancellationToken),
            _ => labels.UsersAsync(keys, cancellationToken),
        };
}

internal sealed class PurchasesReceivedMetric(IAppDbContext db, MetricLabels labels) : PlatformMetric
{
    public override string Key => "erp.purchases_received";

    public override string ModuleKey => ErpModule.ModuleKey;

    public override string Name => L("metrics.receivedAmount");

    public override string Description => L("hints.metricReceived");

    public override string RequiredFeature => ErpFeatures.View;

    public override MetricUnit Unit => MetricUnit.Amount;

    public override IReadOnlyList<MetricDimension> Dimensions =>
    [
        new("supplier", L("metrics.supplier"), EmptyLabel: L("metrics.unknownSupplier")),
        new("product", L("metrics.product")),
    ];

    public override Task<IReadOnlyList<MetricSample>> SampleAsync(MetricScope scope, CancellationToken cancellationToken)
    {
        var lines = from d in db.ErpStockDocuments
                    where (d.Kind == ErpStockDocumentKind.Receipt || d.Kind == ErpStockDocumentKind.PurchaseReturn) && d.CreatedAt >= scope.From && d.CreatedAt < scope.To
                    join o in db.ErpPurchaseOrders on d.PurchaseOrderId equals o.Id
                    from l in d.Lines
                    select new { d.CreatedAt, d.Currency, o.SupplierId, l.ProductId, Value = (d.Kind == ErpStockDocumentKind.Receipt ? 1 : -1) * l.Amount };
        var rows = scope.Breakdown switch
        {
            "supplier" => lines.Select(x => new MetricRow { At = x.CreatedAt, Group = x.SupplierId.ToString()!, Currency = x.Currency, Value = x.Value }),
            "product" => lines.Select(x => new MetricRow { At = x.CreatedAt, Group = x.ProductId.ToString(), Currency = x.Currency, Value = x.Value }),
            _ => lines.Select(x => new MetricRow { At = x.CreatedAt, Currency = x.Currency, Value = x.Value }),
        };
        return rows.ByDayAsync(scope.TimeZone, cancellationToken);
    }

    public override Task<IReadOnlyDictionary<string, string>> LabelsAsync(string dimension, IReadOnlyCollection<string> keys, CancellationToken cancellationToken)
        => dimension == "product" ? labels.ProductsAsync(keys, cancellationToken) : labels.CompaniesAsync(keys, cancellationToken);
}
