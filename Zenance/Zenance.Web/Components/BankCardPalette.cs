namespace Zenance.Web.Components;

public static class BankCardPalette
{
    public static string ClassFor(string bankName)
    {
        var name = bankName.Trim().ToLowerInvariant();

        if (name.Contains("gcash")) return "bank-gcash";
        if (name.Contains("maya")) return "bank-maya";
        if (name.Contains("shopeepay")) return "bank-shopeepay";
        if (name.Contains("grabpay") || name == "grab") return "bank-grab";
        if (name.Contains("coins.ph") || name.Contains("coinsph")) return "bank-coinsph";
        if (name.Contains("palawanpay")) return "bank-palawanpay";
        if (name.Contains("diskartech")) return "bank-diskartech";
        if (name.Contains("komo")) return "bank-komo";
        if (name.Contains("uno digital")) return "bank-uno";
        if (name.Contains("seabank")) return "bank-seabank";
        if (name.Contains("lazada wallet")) return "bank-lazada";
        if (name.Contains("bayad")) return "bank-bayad";
        if (name.Contains("starpay")) return "bank-starpay";
        if (name.Contains("tayocash")) return "bank-tayocash";
        if (name.Contains("juancash")) return "bank-juancash";
        if (name.Contains("cebuana xpress")) return "bank-cebuana";
        if (name.Contains("ussc money")) return "bank-ussc";
        if (name.Contains("vybe")) return "bank-vybe";
        if (name.Contains("easypay")) return "bank-easypay";
        if (name.Contains("bizmoto")) return "bank-bizmoto";
        if (name.Contains("wise")) return "bank-wise";
        if (name.Contains("cimb")) return "bank-cimb";
        if (name.Contains("maribank")) return "bank-maribank";
        if (name.Contains("uniondigital")) return "bank-uniondigital";
        if (name.Contains("ownbank")) return "bank-ownbank";
        if (name.Contains("netbank")) return "bank-netbank";
        if (name.Contains("overseas filipino")) return "bank-ofb";
        if (name.Contains("standard chartered")) return "bank-standard-chartered";
        if (name.Contains("shinhan")) return "bank-shinhan";
        if (name.Contains("ctbc")) return "bank-ctbc";
        if (name.Contains("yuanta")) return "bank-yuanta";
        if (name.Contains("bank of china")) return "bank-bank-of-china";
        if (name.Contains("philippine veterans")) return "bank-veterans";
        if (name == "pbcom" || name.StartsWith("pbcom ")) return "bank-pbcom";
        if (name.Contains("tonik")) return "bank-tonik";
        if (name.Contains("gotyme")) return "bank-gotyme";
        if (name.Contains("maybank")) return "bank-maybank";
        if (name.Contains("hsbc")) return "bank-hsbc";
        if (name.Contains("citibank") || name.StartsWith("citi")) return "bank-citi";
        if (name.Contains("sterling")) return "bank-sterling";
        if (name.Contains("robinsons")) return "bank-robinsons";
        if (name.Contains("philippine business") || name == "pbb" || name.StartsWith("pbb ")) return "bank-pbb";
        if (name.Contains("security bank")) return "bank-security";
        if (name.Contains("eastwest")) return "bank-eastwest";
        if (name.Contains("metrobank")) return "bank-metrobank";
        if (name.Contains("unionbank")) return "bank-unionbank";
        if (name.Contains("landbank")) return "bank-landbank";
        if (name.Contains("china bank")) return "bank-chinabank";
        if (name.Contains("bank of commerce")) return "bank-commerce";
        if (name.Contains("bpi")) return "bank-bpi";
        if (name.Contains("bdo")) return "bank-bdo";
        if (name.Contains("pnb")) return "bank-pnb";
        if (name.Contains("rcbc")) return "bank-rcbc";
        if (name.Contains("psbank")) return "bank-psbank";
        if (name == "dbp" || name.StartsWith("dbp ")) return "bank-dbp";
        if (name.Contains("ucpb")) return "bank-ucpb";
        if (name == "aub" || name.StartsWith("aub ")) return "bank-aub";

        return "bank-default";
    }
}
