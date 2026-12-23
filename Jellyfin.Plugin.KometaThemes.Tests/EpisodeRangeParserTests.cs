using Jellyfin.Plugin.KometaThemes.Resolving;

namespace Jellyfin.Plugin.KometaThemes.Tests;

/// <summary>
/// The episode lists animethemes.moe writes.
/// </summary>
public class EpisodeRangeParserTests
{
    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void Parse_EmptyOrNull_ReturnsEmpty(string? input)
    {
        var result = EpisodeRangeParser.Parse(input);
        Assert.Empty(result);
    }

    [Fact]
    public void Parse_SingleEpisode()
    {
        var result = EpisodeRangeParser.Parse("5");
        Assert.Single(result);
        Assert.Equal(5, result[0].StartEpisode);
        Assert.Equal(5, result[0].EndEpisode);
    }

    [Fact]
    public void Parse_Range()
    {
        var result = EpisodeRangeParser.Parse("1-3");
        Assert.Single(result);
        Assert.Equal(1, result[0].StartEpisode);
        Assert.Equal(3, result[0].EndEpisode);
    }

    [Fact]
    public void Parse_MultipleCommaSeparated()
    {
        var result = EpisodeRangeParser.Parse("1, 5-7, 10");
        Assert.Equal(3, result.Count);
        Assert.Equal(1, result[0].StartEpisode);
        Assert.Equal(5, result[1].StartEpisode);
        Assert.Equal(10, result[2].StartEpisode);
    }

    [Fact]
    public void Parse_InvalidPartsAreIgnored()
    {
        var result = EpisodeRangeParser.Parse("abc, 1-2, xyz-5, 3");
        Assert.Equal(2, result.Count);
        Assert.Equal(1, result[0].StartEpisode);
        Assert.Equal(3, result[1].StartEpisode);
    }

    [Fact]
    public void Parse_NegativeIgnored()
    {
        var result = EpisodeRangeParser.Parse("-1, 2-4");
        Assert.Single(result);
        Assert.Equal(2, result[0].StartEpisode);
    }

    [Fact]
    public void Parse_ReversedRangeIgnoredEnd()
    {
        var result = EpisodeRangeParser.Parse("5-3");
        Assert.Single(result);
        Assert.Equal(5, result[0].StartEpisode);
        Assert.Equal(5, result[0].EndEpisode);
    }

    [Theory]
    [InlineData("13-", 13, 13, true)]
    [InlineData("3-??", 3, 3, true)]
    [InlineData("??-12", 1, 12, false)]
    [InlineData("1 – 12", 1, 12, false)]
    public void Parse_ReadsRangesWithoutAStartOrAnEnd(string input, int start, int end, bool open)
        => Assert.Equal(new EpisodeRange(start, end, open), Assert.Single(EpisodeRangeParser.Parse(input)));

    [Theory]
    [InlineData("1, 3-", 2)]
    [InlineData("1-13. 15", 2)]
    [InlineData("2-5 & 7", 2)]
    [InlineData("BD 3", 0)]
    [InlineData("??", 0)]
    public void Parse_ReadsTheSpellingsOfTheCatalogue(string input, int parts)
        => Assert.Equal(parts, EpisodeRangeParser.Parse(input).Count);

    [Fact]
    public void OpenRange_OverlapsEveryLaterWindow()
    {
        var open = new EpisodeRange(13, 13, Open: true);
        Assert.False(open.Overlaps(new EpisodeWindow(1, 12)));
        Assert.True(open.Overlaps(new EpisodeWindow(13, 24)));
        Assert.True(open.Overlaps(new EpisodeWindow(25, 36)));
    }

    [Fact]
    public void MergeRanges_KeepsAnOpenEnd_AndCutsItToAWindow()
    {
        var ranges = EpisodeRangeParser.Parse("1, 3-");
        Assert.Equal([[1, 1], [3, null]], Api.ItemDetailsBuilder.MergeRanges(ranges));
        Assert.Equal([[1, 12]], Api.ItemDetailsBuilder.MergeRanges(ranges, new EpisodeWindow(13, 24)));
        Assert.Equal([[2, null]], Api.ItemDetailsBuilder.MergeRanges(EpisodeRangeParser.Parse("2-, 5-9")));
    }

    [Fact]
    public void Parse_Deduplicates()
    {
        var result = EpisodeRangeParser.Parse("1-2,1-2,3");
        Assert.Equal(2, result.Count);
    }
}
